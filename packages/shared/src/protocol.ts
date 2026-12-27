import { z } from "zod";

export const RETENTION_DAYS = 7;
/** 問い合わせと管理者の操作記録を残す日数 */
export const RECORD_RETENTION_DAYS = 365;
export const DAY_MS = 86_400_000;
export const MAX_NG_WORDS = 200;

export const roomSettingsSchema = z.object({
  ngWords: z.array(z.string().trim().min(1).max(40)).max(MAX_NG_WORDS).default([]),
  ngAction: z.enum(["reject", "mask"]).default("reject"),
  maxLength: z.number().int().min(1).max(200).default(50),
  intervalSec: z.number().int().min(0).max(60).default(3),
  allowEmoji: z.boolean().default(true),
  allowStamps: z.boolean().default(true),
  allowConfetti: z.boolean().default(true),
});
export type RoomSettings = z.infer<typeof roomSettingsSchema>;

export const roomNameSchema = z.string().trim().min(1).max(60);

/** 投稿画面に見せる設定。NGワードの中身は含めない */
export type PublicRoom = {
  name: string;
  open: boolean;
} & Pick<RoomSettings, "maxLength" | "intervalSec" | "allowEmoji" | "allowStamps" | "allowConfetti">;

export const postCommentSchema = z.object({
  text: z.string().max(4000),
  big: z.boolean().default(true),
  clientId: z.uuid(),
});
export type PostComment = z.input<typeof postCommentSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("room.state"), name: z.string(), open: z.boolean() }),
  /** IDが使えなくなった。切断の通知は環境によって遅れるため、その前に送る */
  z.object({ type: z.literal("room.gone") }),
  z.object({
    type: z.literal("comment.created"),
    id: z.string(),
    body: z.object({ text: z.string() }),
    big: z.boolean(),
    confetti: z.boolean(),
  }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;

/** WebSocket を閉じるときの理由。4000番台はアプリ用に自由に使える範囲 */
export const CloseCode = { roomGone: 4404, tooMany: 4429 } as const;

export type ErrorCode =
  | "invalid"
  | "unauthorized"
  | "forbidden"
  | "suspended"
  | "not_found"
  | "room_closed"
  | "ng_word"
  | "too_long"
  | "emoji_not_allowed"
  | "stamp_not_allowed"
  | "too_fast"
  | "too_many"
  | "open_limit"
  | "room_limit"
  | "conflict";
export type ApiError = { error: ErrorCode; retryAfterMs?: number; openRooms?: { id: string; name: string }[] };
