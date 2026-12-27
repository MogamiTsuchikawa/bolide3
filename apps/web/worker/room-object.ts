import { CloseCode, DAY_MS, RETENTION_DAYS, type ServerMessage } from "@bolide3/shared";
import { DurableObject } from "cloudflare:workers";
import type { AppEnv } from "./env.ts";

const RETENTION_MS = RETENTION_DAYS * DAY_MS;
const MAX_VIEWERS = 100;
const MAX_PER_SECOND = 30;

export type RoomState = { name: string; open: boolean };
export type NewComment = { text: string; big: boolean; confetti: boolean; clientId: string; intervalMs: number };
export type PostResult = { ok: true } | { ok: false; error: "too_fast" | "too_many"; retryAfterMs: number };
export type HistoryItem = { id: number; at: number; text: string };

/** ルーム1つ分の配信と履歴。受付の可否や設定は D1 が正で、判定は Worker 側で済ませてから呼ぶ */
export class RoomObject extends DurableObject<AppEnv> {
  private recent: number[] = [];

  constructor(ctx: DurableObjectState, env: AppEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, client TEXT NOT NULL, text TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS comments_client ON comments (client, id);
      CREATE INDEX IF NOT EXISTS comments_at ON comments (at);
    `);
    // 休止したまま返事ができるので、接続を保つための ping で料金がかからない
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /** WebSocket の接続。ルームの状態は Worker がヘッダーで渡す */
  override async fetch(request: Request): Promise<Response> {
    const state = JSON.parse(decodeURIComponent(request.headers.get("x-room-state")!)) as RoomState;
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (this.ctx.getWebSockets().length > MAX_VIEWERS) server.close(1013, "too many viewers");
    else server.send(encode({ type: "room.state", ...state }));
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage() {
    // 画面側から受け取るものはない。ping は自動で返る
  }

  async post(comment: NewComment): Promise<PostResult> {
    const now = Date.now();
    const { sql } = this.ctx.storage;
    const last = sql.exec<{ at: number }>("SELECT at FROM comments WHERE client = ? ORDER BY id DESC LIMIT 1", comment.clientId).toArray()[0];
    const wait = last ? last.at + comment.intervalMs - now : 0;
    if (wait > 0) return { ok: false, error: "too_fast", retryAfterMs: wait };
    this.recent = this.recent.filter((at) => at > now - 1000);
    if (this.recent.length >= MAX_PER_SECOND) return { ok: false, error: "too_many", retryAfterMs: 1000 };
    this.recent.push(now);

    const { id } = sql.exec<{ id: number }>("INSERT INTO comments (at, client, text) VALUES (?, ?, ?) RETURNING id", now, comment.clientId, comment.text).one();
    this.broadcast({ type: "comment.created", id: String(id), body: { text: comment.text }, big: comment.big, confetti: comment.confetti });
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + RETENTION_MS);
    return { ok: true };
  }

  async history(before: number | null, limit: number): Promise<HistoryItem[]> {
    return this.ctx.storage.sql
      .exec<HistoryItem>("SELECT id, at, text FROM comments WHERE at > ? AND id < ? ORDER BY id DESC LIMIT ?", Date.now() - RETENTION_MS, before ?? Number.MAX_SAFE_INTEGER, limit)
      .toArray();
  }

  async count(): Promise<number> {
    return this.ctx.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM comments WHERE at > ?", Date.now() - RETENTION_MS).one().n;
  }

  async viewers(): Promise<number> {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).length;
  }

  async clearHistory() {
    this.ctx.storage.sql.exec("DELETE FROM comments");
    await this.ctx.storage.deleteAlarm();
  }

  async setState(state: RoomState) {
    this.broadcast({ type: "room.state", ...state });
  }

  /** IDが使えなくなったので、つながっている画面を切り離す。履歴は残す */
  async release() {
    this.broadcast({ type: "room.gone" });
    for (const ws of this.ctx.getWebSockets()) ws.close(CloseCode.roomGone, "room id released");
  }

  async destroy() {
    await this.release();
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    // 表を作り直すため、次の呼び出しで初期化からやり直す。すぐ止めると、送りかけの room.gone が捨てられる
    this.ctx.waitUntil(scheduler.wait(1000).then(() => this.ctx.abort("room deleted")));
  }

  /** 7日を過ぎたコメントを消し、残りがあれば次に期限が来る時刻に起こしてもらう */
  override async alarm() {
    const { sql } = this.ctx.storage;
    sql.exec("DELETE FROM comments WHERE at <= ?", Date.now() - RETENTION_MS);
    const { at } = sql.exec<{ at: number | null }>("SELECT MIN(at) AS at FROM comments").one();
    if (at !== null) await this.ctx.storage.setAlarm(at + RETENTION_MS);
  }

  private broadcast(message: ServerMessage) {
    const data = encode(message);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(data);
      } catch {
        // 閉じている途中の接続には送れない
      }
    }
  }
}

const encode = (message: ServerMessage) => JSON.stringify(message);
