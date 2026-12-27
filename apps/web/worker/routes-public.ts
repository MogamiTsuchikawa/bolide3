import {
  cleanComment, commentLength, containsNgWord, CloseCode, hasEmoji, hasStamp, isEmojiOnly, isRoomId, maskNgWords, postCommentSchema, type PublicRoom,
} from "@bolide3/shared";
import { Hono } from "hono";
import { clientKey, fail, type Ctx, type HonoEnv } from "./http.ts";
import { readSettings, roomStub, touchRoom } from "./rooms.ts";

/** IDからルームを探す。存在しないIDを試しすぎた接続元には、正しいIDでも答えない */
const findRoom = async (c: Ctx, code: string) => {
  const guard = c.env.GUARDS.get(c.env.GUARDS.idFromName(clientKey(c.req.raw)));
  const [blocked, room] = await Promise.all([
    guard.isBlocked(),
    isRoomId(code) ? c.var.db.room.findUnique({ where: { code }, include: { owner: { select: { suspendedAt: true } } } }) : null,
  ]);
  if (blocked) return "too_many" as const;
  if (!room || room.suspendedAt || room.owner.suspendedAt) {
    await guard.miss();
    return "not_found" as const;
  }
  return room;
};

const refuseSocket = (code: number, reason: string) => {
  const { 0: client, 1: server } = new WebSocketPair();
  server.accept();
  server.close(code, reason);
  return new Response(null, { status: 101, webSocket: client });
};

export const publicRoutes = new Hono<HonoEnv>()
  .get("/:code", async (c) => {
    const room = await findRoom(c, c.req.param("code"));
    if (typeof room === "string") return fail(c, room);
    const { maxLength, intervalSec, allowEmoji, allowStamps, allowConfetti } = readSettings(room.settings);
    return c.json({ name: room.name, open: room.open, maxLength, intervalSec, allowEmoji, allowStamps, allowConfetti } satisfies PublicRoom);
  })
  .get("/:code/ws", async (c) => {
    if (c.req.header("upgrade")?.toLowerCase() !== "websocket") return fail(c, "invalid");
    const room = await findRoom(c, c.req.param("code"));
    // ブラウザーは接続前の失敗の理由を読めないため、いったんつないでから理由付きで閉じる
    if (room === "not_found") return refuseSocket(CloseCode.roomGone, "room not found");
    if (room === "too_many") return refuseSocket(CloseCode.tooMany, "too many attempts");
    return roomStub(c.env, room.id).fetch("https://room/ws", {
      headers: { upgrade: "websocket", "x-room-state": encodeURIComponent(JSON.stringify({ name: room.name, open: room.open })) },
    });
  })
  .post("/:code/comments", async (c) => {
    const { success } = await c.env.POST_LIMIT.limit({ key: clientKey(c.req.raw) });
    if (!success) return fail(c, "too_many", { retryAfterMs: 10_000 });
    const body = postCommentSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return fail(c, "invalid");
    const [room, globalWords] = await Promise.all([findRoom(c, c.req.param("code")), c.var.db.globalNgWord.findMany({ select: { word: true } })]);
    if (typeof room === "string") return fail(c, room);
    if (!room.open) return fail(c, "room_closed");

    const settings = readSettings(room.settings);
    let text = cleanComment(body.data.text);
    if (!text) return fail(c, "invalid");
    if (commentLength(text) > settings.maxLength) return fail(c, "too_long");
    if (!settings.allowStamps && hasStamp(text)) return fail(c, "stamp_not_allowed");
    if (!settings.allowEmoji && hasEmoji(text)) return fail(c, "emoji_not_allowed");
    if (containsNgWord(text, globalWords.map((w) => w.word))) return fail(c, "ng_word");
    if (containsNgWord(text, settings.ngWords)) {
      const masked = maskNgWords(text, settings.ngWords);
      // スタンプで区切るなどして伏せきれないときは止める
      if (settings.ngAction === "reject" || containsNgWord(masked, settings.ngWords)) return fail(c, "ng_word");
      text = masked;
    }

    const result = await roomStub(c.env, room.id).post({
      text, big: body.data.big && isEmojiOnly(text), confetti: settings.allowConfetti, clientId: body.data.clientId, intervalMs: settings.intervalSec * 1000,
    });
    if (!result.ok) return fail(c, result.error, { retryAfterMs: result.retryAfterMs });
    c.executionCtx.waitUntil(touchRoom(c.var.db, room));
    return c.json({ text }, 201);
  });
