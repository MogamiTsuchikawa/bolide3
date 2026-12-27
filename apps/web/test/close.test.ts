import { afterAll, beforeAll, expect, test } from "vitest";
import { signUp, startServer, watch } from "./helpers.ts";
let ctx: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { ctx = await startServer(); }, 60_000);
afterAll(() => ctx?.server.close());

test("存在しないIDは理由付きで閉じる", async () => {
  expect(await (await watch(ctx.url, "AAAAAA")).closed).toBe(4404);
});
test("IDを作り直すと、つながっている画面を理由付きで閉じる", async () => {
  const client = await signUp(ctx.server, "close@example.com", "10.0.0.1");
  const { body: room } = await client.call("/api/my/rooms", { method: "POST", body: { name: "a" } });
  const viewer = await watch(ctx.url, room.code);
  await viewer.wait(1);
  const t = Date.now();
  await client.call(`/api/my/rooms/${room.id}/code`, { method: "POST" });
  expect(await viewer.closed).toBe(4404);
  expect(Date.now() - t).toBeLessThan(1500);
});
