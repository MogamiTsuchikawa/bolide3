import { roomNameSchema, roomSettingsSchema } from "@bolide3/shared";
import { Hono } from "hono";
import { z } from "zod";
import type { Room } from "./generated/prisma/client.ts";
import { fail, type Ctx, type HonoEnv } from "./http.ts";
import { IDLE_MS, MAX_ROOMS_PER_USER, openRoom, readSettings, renewCode, roomStub } from "./rooms.ts";

const createSchema = z.object({ name: roomNameSchema });
const updateSchema = z.object({ name: roomNameSchema, open: z.boolean(), settings: roomSettingsSchema }).partial();

const view = (room: Room) => ({
  id: room.id,
  code: room.code,
  name: room.name,
  open: room.open,
  suspended: room.suspendedAt !== null,
  settings: readSettings(room.settings),
  releaseAt: room.code ? room.lastActivityAt.getTime() + IDLE_MS : null,
  createdAt: room.createdAt.getTime(),
});
export type OwnerRoom = ReturnType<typeof view>;

const ownRoom = (c: Ctx) => c.var.db.room.findFirst({ where: { id: c.req.param("id"), ownerId: c.var.user.id } });

const openLimitError = async (c: Ctx) => {
  const openRooms = await c.var.db.room.findMany({ where: { ownerId: c.var.user.id, open: true }, select: { id: true, name: true } });
  return fail(c, "open_limit", { openRooms });
};

export const ownerRoutes = new Hono<HonoEnv>()
  .get("/", async (c) => {
    const { id: ownerId } = c.var.user;
    const [rooms, user] = await Promise.all([
      c.var.db.room.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } }),
      c.var.db.user.findUniqueOrThrow({ where: { id: ownerId }, select: { maxOpenRooms: true } }),
    ]);
    const counts = await Promise.all(rooms.map((r) => roomStub(c.env, r.id).count()));
    return c.json({ maxOpenRooms: user.maxOpenRooms, rooms: rooms.map((r, i) => ({ ...view(r), comments: counts[i]! })) });
  })
  .post("/", async (c) => {
    const body = createSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return fail(c, "invalid");
    const { db, user } = c.var;
    if ((await db.room.count({ where: { ownerId: user.id } })) >= MAX_ROOMS_PER_USER) return fail(c, "room_limit");
    const { id } = await db.room.create({ data: { name: body.data.name, ownerId: user.id } });
    // 受付できる数に空きがなければ、止まった状態で作る
    await openRoom(db, id, user.id);
    return c.json(view(await db.room.findUniqueOrThrow({ where: { id } })), 201);
  })
  .get("/:id", async (c) => {
    const room = await ownRoom(c);
    return room ? c.json(view(room)) : fail(c, "not_found");
  })
  .patch("/:id", async (c) => {
    const body = updateSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return fail(c, "invalid");
    const { db, user } = c.var;
    const room = await ownRoom(c);
    if (!room) return fail(c, "not_found");
    const { name, open, settings } = body.data;
    if (open && !room.open) {
      if (room.suspendedAt) return fail(c, "suspended");
      if (!(await openRoom(db, room.id, user.id))) return openLimitError(c);
    }
    const updated = await db.room.update({
      where: { id: room.id },
      data: { name, settings: settings && JSON.stringify(settings), ...(open === false ? { open: false } : {}) },
    });
    if (updated.name !== room.name || updated.open !== room.open) await roomStub(c.env, room.id).setState({ name: updated.name, open: updated.open });
    return c.json(view(updated));
  })
  .delete("/:id", async (c) => {
    const { count } = await c.var.db.room.deleteMany({ where: { id: c.req.param("id"), ownerId: c.var.user.id } });
    if (!count) return fail(c, "not_found");
    await roomStub(c.env, c.req.param("id")).destroy();
    return c.body(null, 204);
  })
  .post("/:id/code", async (c) => {
    const id = c.req.param("id");
    if (!(await renewCode(c.var.db, id, c.var.user.id))) return fail(c, "not_found");
    await roomStub(c.env, id).release();
    return c.json(view(await c.var.db.room.findUniqueOrThrow({ where: { id } })));
  })
  .get("/:id/comments", async (c) => {
    const room = await ownRoom(c);
    if (!room) return fail(c, "not_found");
    const query = z.object({ before: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(1000).default(100) }).safeParse(c.req.query());
    if (!query.success) return fail(c, "invalid");
    return c.json({ comments: await roomStub(c.env, room.id).history(query.data.before ?? null, query.data.limit) });
  })
  .delete("/:id/comments", async (c) => {
    const room = await ownRoom(c);
    if (!room) return fail(c, "not_found");
    await roomStub(c.env, room.id).clearHistory();
    return c.body(null, 204);
  });
