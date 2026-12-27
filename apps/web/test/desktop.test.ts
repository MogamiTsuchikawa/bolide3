import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { Client, startServer } from "./helpers.ts";

const manifest = { version: "0.2.0", notes: "直しました", platforms: {} };
const upstream = { status: 200, body: JSON.stringify(manifest) };
let files: Server, ctx: Awaited<ReturnType<typeof startServer>>, client: Client;
beforeAll(async () => {
  files = createServer((_, res) => res.writeHead(upstream.status).end(upstream.body));
  await new Promise<void>((done) => files.listen(0, "127.0.0.1", done));
  ctx = await startServer({ DESKTOP_UPDATES: `http://127.0.0.1:${(files.address() as AddressInfo).port}/latest.json` });
  client = new Client(ctx.server, "10.3.0.1");
}, 60_000);
afterAll(async () => { await ctx?.server.close(); files?.close(); });

const latest = (status: number, body = "") => { Object.assign(upstream, { status, body }); return client.call("/api/desktop/latest.json"); };

test("更新情報をそのまま返す", async () => {
  const { status, body } = await latest(200, JSON.stringify(manifest));
  expect(status).toBe(200);
  expect(body).toEqual(manifest);
});
test("公開した版がなければ、更新なしと答える", async () => {
  expect((await latest(404)).status).toBe(204);
});
test("取得できないときは失敗を返し、アプリに予備の場所を見てもらう", async () => {
  expect((await latest(500)).status).toBe(502);
  expect((await latest(200, "<html>")).status).toBe(502);
});
