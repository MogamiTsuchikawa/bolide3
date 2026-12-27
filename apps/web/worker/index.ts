import { Hono } from "hono";
import { verifyAdmin } from "./access.ts";
import { createAuth, hasGoogle } from "./auth.ts";
import { receiveMail } from "./contact.ts";
import { latestDesktop } from "./desktop.ts";
import { createDb } from "./db.ts";
import type { AppEnv } from "./env.ts";
import { clientKey, fail, isSameOrigin, type HonoEnv } from "./http.ts";
import { adminRoutes } from "./routes-admin.ts";
import { ownerRoutes } from "./routes-owner.ts";
import { publicRoutes } from "./routes-public.ts";
import { deleteExpired } from "./retention.ts";
import { releaseIdleRooms } from "./rooms.ts";

export { GuardObject } from "./guard-object.ts";
export { RoomObject } from "./room-object.ts";

const app = new Hono<HonoEnv>()
  .basePath("/api")
  .use(async (c, next) => {
    c.set("db", createDb(c.env));
    await next();
    // WebSocket への切り替えの応答はヘッダーを変えられない
    if (c.res.status !== 101) c.header("cache-control", "no-store");
  })
  .get("/config", (c) => c.json({ google: hasGoogle(c.env) }))
  .get("/desktop/latest.json", latestDesktop)
  .on(["GET", "POST"], "/auth/*", async (c) => {
    if (c.req.method === "POST") {
      const { success } = await c.env.AUTH_LIMIT.limit({ key: clientKey(c.req.raw) });
      if (!success) return fail(c, "too_many", { retryAfterMs: 60_000 });
    }
    return createAuth(c.env, c.var.db, (task) => c.executionCtx.waitUntil(task)).handler(c.req.raw);
  })
  .route("/rooms", publicRoutes)
  .use("/my/*", async (c, next) => {
    if (!isSameOrigin(c.req.raw, c.env.APP_URL)) return fail(c, "forbidden");
    const session = await createAuth(c.env, c.var.db, (task) => c.executionCtx.waitUntil(task)).api.getSession({ headers: c.req.raw.headers });
    if (!session) return fail(c, "unauthorized");
    c.set("user", session.user);
    return next();
  })
  .route("/my/rooms", ownerRoutes)
  .use("/admin/*", async (c, next) => {
    if (!isSameOrigin(c.req.raw, c.env.APP_URL)) return fail(c, "forbidden");
    const admin = await verifyAdmin(c.req.raw, c.env);
    if (!admin) return fail(c, "forbidden");
    c.set("admin", admin);
    return next();
  })
  .route("/admin", adminRoutes);

app.notFound((c) => fail(c, "not_found"));
app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "internal" }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_event, env) {
    const db = createDb(env);
    await deleteExpired(db);
    const released = await releaseIdleRooms(env, db);
    if (released) console.log(`投稿のないルーム ${released} 件の受付を止めました`);
  },
  email: (message, env) => receiveMail(message, env, createDb(env)),
} satisfies ExportedHandler<AppEnv>;
