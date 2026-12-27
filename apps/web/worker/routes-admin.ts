import { foldWord } from "@bolide3/shared";
import { Hono } from "hono";
import { z } from "zod";
import { fail, type Ctx, type HonoEnv } from "./http.ts";
import { roomStub } from "./rooms.ts";

const PAGE = 100;
const MAX_GLOBAL_WORDS = 1000;
const userPatch = z.object({ maxOpenRooms: z.number().int().min(0).max(50), suspended: z.boolean() }).partial();

const audit = (c: Ctx, action: string, target: string) => c.var.db.auditLog.create({ data: { actor: c.var.admin, action, target } });
const search = (c: Ctx) => (c.req.query("q") ?? "").trim().slice(0, 100);

export const adminRoutes = new Hono<HonoEnv>()
  .get("/me", async (c) => c.json({ email: c.var.admin, unread: await c.var.db.contactMail.count({ where: { readAt: null } }) }))
  .get("/rooms", async (c) => {
    const q = search(c);
    const rooms = await c.var.db.room.findMany({
      where: q ? { OR: [{ name: { contains: q } }, { code: q }, { owner: { email: { contains: q } } }] } : {},
      include: { owner: { select: { email: true } } },
      orderBy: [{ open: "desc" }, { lastActivityAt: "desc" }],
      take: PAGE,
    });
    const viewers = await Promise.all(rooms.map((r) => (r.code ? roomStub(c.env, r.id).viewers() : 0)));
    return c.json({ rooms: rooms.map((r, i) => ({ id: r.id, name: r.name, code: r.code, owner: r.owner.email, open: r.open, suspended: r.suspendedAt !== null, viewers: viewers[i]! })) });
  })
  .patch("/rooms/:id", async (c) => {
    const body = z.object({ suspended: z.boolean() }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return fail(c, "invalid");
    const id = c.req.param("id");
    const room = await c.var.db.room.findUnique({ where: { id }, select: { name: true } });
    if (!room) return fail(c, "not_found");
    await c.var.db.room.update({ where: { id }, data: body.data.suspended ? { suspendedAt: new Date(), open: false, code: null } : { suspendedAt: null } });
    if (body.data.suspended) await roomStub(c.env, id).release();
    await audit(c, body.data.suspended ? "ルームを停止" : "ルームの停止を解除", room.name);
    return c.body(null, 204);
  })
  .get("/users", async (c) => {
    const q = search(c);
    const users = await c.var.db.user.findMany({
      where: q ? { OR: [{ email: { contains: q } }, { name: { contains: q } }] } : {},
      include: { accounts: { select: { providerId: true } }, rooms: { select: { open: true } } },
      orderBy: { createdAt: "desc" },
      take: PAGE,
    });
    return c.json({
      users: users.map((u) => ({
        id: u.id, email: u.email, providers: u.accounts.map((a) => a.providerId), verified: u.emailVerified, rooms: u.rooms.length, openRooms: u.rooms.filter((r) => r.open).length,
        maxOpenRooms: u.maxOpenRooms, suspended: u.suspendedAt !== null, createdAt: u.createdAt.getTime(),
      })),
    });
  })
  .patch("/users/:id", async (c) => {
    const body = userPatch.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return fail(c, "invalid");
    const { db } = c.var;
    const id = c.req.param("id");
    const user = await db.user.findUnique({ where: { id }, select: { email: true, maxOpenRooms: true, suspendedAt: true } });
    if (!user) return fail(c, "not_found");
    const { maxOpenRooms, suspended } = body.data;
    if (maxOpenRooms !== undefined && maxOpenRooms !== user.maxOpenRooms) {
      await db.user.update({ where: { id }, data: { maxOpenRooms } });
      await audit(c, `受付できる数を${user.maxOpenRooms}から${maxOpenRooms}に変更`, user.email);
    }
    if (suspended !== undefined && suspended !== (user.suspendedAt !== null)) {
      await db.user.update({ where: { id }, data: { suspendedAt: suspended ? new Date() : null } });
      if (suspended) {
        const rooms = await db.room.findMany({ where: { ownerId: id, code: { not: null } }, select: { id: true } });
        await db.session.deleteMany({ where: { userId: id } });
        await db.room.updateMany({ where: { ownerId: id }, data: { open: false, code: null } });
        await Promise.all(rooms.map((r) => roomStub(c.env, r.id).release()));
      }
      await audit(c, suspended ? "利用を停止" : "利用の停止を解除", user.email);
    }
    return c.body(null, 204);
  })
  .delete("/users/:id", async (c) => {
    const { db } = c.var;
    const id = c.req.param("id");
    const user = await db.user.findUnique({ where: { id }, select: { email: true, rooms: { select: { id: true } } } });
    if (!user) return fail(c, "not_found");
    await db.user.deleteMany({ where: { id } });
    await Promise.all(user.rooms.map((r) => roomStub(c.env, r.id).destroy()));
    // 消したあとにメールアドレスが残らないよう、過去の記録も置き換える
    await db.auditLog.updateMany({ where: { target: user.email }, data: { target: "削除済みのアカウント" } });
    await audit(c, "アカウントを削除", "削除済みのアカウント");
    return c.body(null, 204);
  })
  .get("/mails", async (c) => {
    const q = search(c);
    const mails = await c.var.db.contactMail.findMany({
      where: q ? { OR: [{ subject: { contains: q } }, { fromAddress: { contains: q } }, { fromName: { contains: q } }, { text: { contains: q } }] } : {},
      omit: { text: true },
      orderBy: { receivedAt: "desc" },
      take: PAGE,
    });
    return c.json({ mails: mails.map(({ attachments, receivedAt, readAt, ...m }) => ({ ...m, attachments: JSON.parse(attachments) as string[], receivedAt: receivedAt.getTime(), read: readAt !== null })) });
  })
  .get("/mails/:id", async (c) => {
    const mail = await c.var.db.contactMail.findUnique({ where: { id: c.req.param("id") }, select: { text: true } });
    return mail ? c.json(mail) : fail(c, "not_found");
  })
  .patch("/mails/:id", async (c) => {
    const body = z.object({ read: z.boolean() }).safeParse(await c.req.json().catch(() => null));
    if (!body.success) return fail(c, "invalid");
    const { count } = await c.var.db.contactMail.updateMany({ where: { id: c.req.param("id") }, data: { readAt: body.data.read ? new Date() : null } });
    return count ? c.body(null, 204) : fail(c, "not_found");
  })
  .delete("/mails/:id", async (c) => {
    const { count } = await c.var.db.contactMail.deleteMany({ where: { id: c.req.param("id") } });
    if (!count) return fail(c, "not_found");
    await audit(c, "問い合わせを削除", c.req.param("id"));
    return c.body(null, 204);
  })
  .get("/words", async (c) => c.json({ words: (await c.var.db.globalNgWord.findMany({ orderBy: { createdAt: "desc" } })).map((w) => ({ id: w.id, word: w.word, createdBy: w.createdBy })) }))
  .post("/words", async (c) => {
    const body = z.object({ word: z.string().trim().min(1).max(40) }).safeParse(await c.req.json().catch(() => null));
    if (!body.success || !foldWord(body.data.word)) return fail(c, "invalid");
    const { word } = body.data;
    if ((await c.var.db.globalNgWord.count()) >= MAX_GLOBAL_WORDS) return fail(c, "room_limit");
    await c.var.db.globalNgWord.upsert({ where: { word }, create: { word, createdBy: c.var.admin }, update: {} });
    await audit(c, "共通NGワードを追加", word);
    return c.body(null, 204);
  })
  .delete("/words/:id", async (c) => {
    const word = await c.var.db.globalNgWord.findUnique({ where: { id: c.req.param("id") } });
    if (!word) return fail(c, "not_found");
    await c.var.db.globalNgWord.deleteMany({ where: { id: word.id } });
    await audit(c, "共通NGワードを削除", word.word);
    return c.body(null, 204);
  })
  .get("/logs", async (c) => c.json({ logs: (await c.var.db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: PAGE })).map((l) => ({ ...l, createdAt: l.createdAt.getTime() })) }));
