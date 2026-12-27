import type { ApiError, ErrorCode } from "@bolide3/shared";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Auth } from "./auth.ts";
import type { Db } from "./db.ts";
import type { AppEnv } from "./env.ts";

export type SessionUser = { id: string; email: string; name: string };
export type HonoEnv = { Bindings: AppEnv; Variables: { db: Db; auth: Auth; user: SessionUser; admin: string } };
export type Ctx = Context<HonoEnv>;

const STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  invalid: 400, unauthorized: 401, forbidden: 403, suspended: 403, not_found: 404, room_closed: 409, ng_word: 422, too_long: 422,
  emoji_not_allowed: 422, stamp_not_allowed: 422, too_fast: 429, too_many: 429, open_limit: 409, room_limit: 409, conflict: 409,
};
export const fail = (c: Context, error: ErrorCode, extra: Omit<ApiError, "error"> = {}) => c.json({ error, ...extra } satisfies ApiError, STATUS[error]);

/** 接続元を表す文字列。IPv6 は利用者ごとに /64 が割り当てられるため、その単位でまとめる */
export const clientKey = (request: Request): string => {
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.split("::");
  const groups = head.split(":").filter(Boolean);
  if (tail !== undefined) while (groups.length < 4) groups.push("0");
  return groups.slice(0, 4).join(":");
};

/** 書き込みは同じサイトの画面からだけ受け付ける */
export const isSameOrigin = (request: Request, appUrl: string): boolean =>
  request.method === "GET" || request.method === "HEAD" || request.headers.get("origin") === new URL(appUrl).origin;
