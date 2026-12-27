import { CloseCode, isRoomId, serverMessageSchema, type ServerMessage } from "@bolide3/shared";

export type ConnectionState =
  | { status: "idle" }
  | { status: "connecting" }
  | { status: "online"; name: string; open: boolean }
  /** 切断後の再接続待ち */
  | { status: "retrying"; name?: string }
  | { status: "not_found" }
  | { status: "blocked" };

export type CommentMessage = Extract<ServerMessage, { type: "comment.created" }>;
type Handlers = { onState: (state: ConnectionState) => void; onComment?: (comment: CommentMessage) => void };
type SocketLike = Pick<WebSocket, "send" | "close" | "readyState"> & {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
};

const PING_MS = 25_000;
const MAX_DELAY_MS = 15_000;

export const retryDelay = (attempt: number, random = Math.random()): number =>
  Math.min(MAX_DELAY_MS, 500 * 2 ** Math.min(attempt, 10)) * (0.5 + random / 2);

export const roomSocketUrl = (server: string, roomId: string): string =>
  `${server.replace(/^http/, "ws").replace(/\/$/, "")}/api/rooms/${roomId}/ws`;

/** ルームへの接続を保つ。切れたら間隔をあけてつなぎ直す */
export class RoomConnection {
  private socket: SocketLike | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private ping: ReturnType<typeof setInterval> | undefined;
  private attempt = 0;
  private awaitingPong = false;
  private closed = false;
  private name: string | undefined;
  private url: string;
  private handlers: Handlers;
  private create: (url: string) => SocketLike;

  constructor(server: string, roomId: string, handlers: Handlers, create = (url: string) => new WebSocket(url) as unknown as SocketLike) {
    this.url = roomSocketUrl(server, roomId);
    this.handlers = handlers;
    this.create = create;
    if (!isRoomId(roomId)) {
      this.closed = true;
      handlers.onState({ status: "idle" });
      return;
    }
    handlers.onState({ status: "connecting" });
    this.connect();
  }

  private connect() {
    const socket = this.create(this.url);
    this.socket = socket;
    this.awaitingPong = false;
    socket.onopen = () => {
      this.ping = setInterval(() => {
        // 前回の ping に返事がなければ、見かけだけの接続とみなしてつなぎ直す
        if (this.awaitingPong) return this.drop(socket);
        this.awaitingPong = true;
        socket.send("ping");
      }, PING_MS);
    };
    socket.onmessage = ({ data }) => {
      this.awaitingPong = false;
      if (typeof data !== "string" || data === "pong") return;
      const message = parseMessage(data);
      if (!message) return;
      if (message.type === "room.gone") {
        this.detach(socket);
        this.lost(CloseCode.roomGone);
      } else if (message.type === "room.state") {
        this.attempt = 0;
        this.name = message.name;
        this.handlers.onState({ status: "online", name: message.name, open: message.open });
      } else this.handlers.onComment?.(message);
    };
    socket.onclose = ({ code }) => this.lost(code);
  }

  private drop(socket: SocketLike) {
    this.detach(socket);
    this.lost(1006);
  }

  private detach(socket: SocketLike) {
    socket.onopen = socket.onmessage = socket.onclose = null;
    if (socket.readyState < 2) socket.close();
  }

  private lost(code: number) {
    clearInterval(this.ping);
    this.socket = null;
    if (this.closed) return;
    if (code === CloseCode.roomGone) {
      this.closed = true;
      return this.handlers.onState({ status: "not_found" });
    }
    if (code === CloseCode.tooMany) {
      this.closed = true;
      return this.handlers.onState({ status: "blocked" });
    }
    this.handlers.onState({ status: "retrying", name: this.name });
    this.retry = setTimeout(() => this.connect(), retryDelay(this.attempt++));
  }

  close() {
    this.closed = true;
    clearTimeout(this.retry);
    clearInterval(this.ping);
    if (this.socket) this.detach(this.socket);
    this.socket = null;
  }
}

const parseMessage = (data: string): ServerMessage | null => {
  try {
    return serverMessageSchema.safeParse(JSON.parse(data)).data ?? null;
  } catch {
    return null;
  }
};
