import type { ApiError, ErrorCode, PostComment, PublicRoom, RoomSettings } from "@bolide3/shared";

export class ApiFailure extends Error {
  readonly code: ErrorCode | "network" | "internal";
  readonly detail: Partial<ApiError>;
  constructor(code: ErrorCode | "network" | "internal", detail: Partial<ApiError> = {}) {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

const request = async <T>(path: string, method = "GET", body?: unknown): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  } catch {
    throw new ApiFailure("network");
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new ApiFailure(data?.error ?? "internal", data ?? {});
  return data as T;
};

export type OwnerRoom = { id: string; code: string | null; name: string; open: boolean; suspended: boolean; settings: RoomSettings; releaseAt: number | null; createdAt: number };
export type HistoryItem = { id: number; at: number; text: string };
export type AdminRoom = { id: string; name: string; code: string | null; owner: string; open: boolean; suspended: boolean; viewers: number };
export type AdminUser = { id: string; email: string; providers: string[]; verified: boolean; rooms: number; openRooms: number; maxOpenRooms: number; suspended: boolean; createdAt: number };
export type AdminWord = { id: string; word: string; createdBy: string };
export type AdminLog = { id: string; actor: string; action: string; target: string; createdAt: number };

export type AdminMail = { id: string; fromAddress: string; fromName: string; subject: string; attachments: string[]; receivedAt: number; read: boolean };

export const api = {
  config: () => request<{ google: boolean }>("/config"),
  room: (code: string) => request<PublicRoom>(`/rooms/${code}`),
  post: (code: string, body: PostComment) => request<{ text: string }>(`/rooms/${code}/comments`, "POST", body),
  my: {
    list: () => request<{ maxOpenRooms: number; rooms: (OwnerRoom & { comments: number })[] }>("/my/rooms"),
    create: (name: string) => request<OwnerRoom>("/my/rooms", "POST", { name }),
    get: (id: string) => request<OwnerRoom>(`/my/rooms/${id}`),
    update: (id: string, body: { name?: string; open?: boolean; settings?: RoomSettings }) => request<OwnerRoom>(`/my/rooms/${id}`, "PATCH", body),
    remove: (id: string) => request<null>(`/my/rooms/${id}`, "DELETE"),
    renew: (id: string) => request<OwnerRoom>(`/my/rooms/${id}/code`, "POST"),
    comments: (id: string, before?: number, limit = 100) => request<{ comments: HistoryItem[] }>(`/my/rooms/${id}/comments?limit=${limit}${before ? `&before=${before}` : ""}`),
    clear: (id: string) => request<null>(`/my/rooms/${id}/comments`, "DELETE"),
  },
  admin: {
    me: () => request<{ email: string; unread: number }>("/admin/me"),
    rooms: (q: string) => request<{ rooms: AdminRoom[] }>(`/admin/rooms?q=${encodeURIComponent(q)}`),
    room: (id: string, suspended: boolean) => request<null>(`/admin/rooms/${id}`, "PATCH", { suspended }),
    users: (q: string) => request<{ users: AdminUser[] }>(`/admin/users?q=${encodeURIComponent(q)}`),
    user: (id: string, body: { maxOpenRooms?: number; suspended?: boolean }) => request<null>(`/admin/users/${id}`, "PATCH", body),
    removeUser: (id: string) => request<null>(`/admin/users/${id}`, "DELETE"),
    mails: (q: string) => request<{ mails: AdminMail[] }>(`/admin/mails?q=${encodeURIComponent(q)}`),
    mail: (id: string) => request<{ text: string }>(`/admin/mails/${id}`),
    markMail: (id: string, read: boolean) => request<null>(`/admin/mails/${id}`, "PATCH", { read }),
    removeMail: (id: string) => request<null>(`/admin/mails/${id}`, "DELETE"),
    words: () => request<{ words: AdminWord[] }>("/admin/words"),
    addWord: (word: string) => request<null>("/admin/words", "POST", { word }),
    removeWord: (id: string) => request<null>(`/admin/words/${id}`, "DELETE"),
    logs: () => request<{ logs: AdminLog[] }>("/admin/logs"),
  },
};

export const errorText = (error: unknown): string => {
  const code = error instanceof ApiFailure ? error.code : "internal";
  switch (code) {
    case "network": return "通信できませんでした。接続を確かめて、もう一度ためしてください。";
    case "unauthorized": return "ログインの期限が切れました。もう一度ログインしてください。";
    case "forbidden": return "この操作をする権限がありません。";
    case "suspended": return "システム管理者が利用を止めています。";
    case "not_found": return "見つかりませんでした。削除されたか、IDが変わった可能性があります。";
    case "room_closed": return "このルームは、いま受付を止めています。";
    case "ng_word": return "このルームで使えない言葉が入っています。書きかえてもう一度送ってください。";
    case "too_long": return "文字数が多すぎます。短くしてもう一度送ってください。";
    case "emoji_not_allowed": return "このルームでは絵文字を使えません。";
    case "stamp_not_allowed": return "このルームでは動くスタンプを使えません。";
    case "too_fast": return "続けて送るには、少し待ってください。";
    case "too_many": return "アクセスが集中しています。しばらく待ってから、もう一度ためしてください。";
    case "open_limit": return "同時に受付できるルームの数を超えています。";
    case "room_limit": return "これ以上は登録できません。使わないものを削除してください。";
    case "invalid": case "conflict": return "入力の内容を確かめてください。";
    default: return "うまくいきませんでした。しばらく待ってから、もう一度ためしてください。";
  }
};

type AuthError = { code?: string; error?: string };
const auth = async <T>(path: string, body?: unknown): Promise<{ data: T | null; error: string | null }> => {
  try {
    const response = await fetch(`/api/auth${path}`, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    return response.ok ? { data, error: null } : { data: null, error: authErrorText((data ?? {}) as AuthError) };
  } catch {
    return { data: null, error: errorText(new ApiFailure("network")) };
  }
};
const authErrorText = ({ code, error }: AuthError): string => {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD": return "メールアドレスかパスワードが違います。";
    case "EMAIL_NOT_VERIFIED": return "メールアドレスの確認がまだです。確認メールをもう一度送ったので、中のボタンを押してください。";
    case "PASSWORD_TOO_SHORT": return "パスワードは8文字以上にしてください。";
    case "PASSWORD_TOO_LONG": return "パスワードは128文字以内にしてください。";
    case "INVALID_EMAIL": case "VALIDATION_ERROR": return "メールアドレスを確かめてください。";
    case "INVALID_TOKEN": return "リンクの期限が切れています。再設定のメールをもう一度送ってください。";
    case "SUSPENDED": return "このアカウントは、システム管理者が利用を止めています。";
    default: return errorText(new ApiFailure(error === "too_many" ? "too_many" : "internal"));
  }
};

export type Me = { user: { id: string; email: string; name: string } } | null;
export const session = {
  get: async () => (await auth<Me>("/get-session")).data,
  signIn: (email: string, password: string) => auth("/sign-in/email", { email, password, callbackURL: "/rooms" }),
  signUp: (email: string, password: string) => auth("/sign-up/email", { email, password, name: email.split("@")[0], callbackURL: "/rooms" }),
  google: () => auth<{ url?: string }>("/sign-in/social", { provider: "google", callbackURL: "/rooms", errorCallbackURL: "/login" }),
  forgot: (email: string) => auth("/request-password-reset", { email, redirectTo: "/reset" }),
  reset: (token: string, newPassword: string) => auth("/reset-password", { token, newPassword }),
  signOut: () => auth("/sign-out", {}),
};
