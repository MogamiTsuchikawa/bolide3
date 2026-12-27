import { DAY_MS, isRoomId } from "@bolide3/shared";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { Client, lastMailUrl, signUp, startServer, watch } from "./helpers.ts";

let ctx: Awaited<ReturnType<typeof startServer>>;
let owner: Client, admin: Client;
beforeAll(async () => {
  ctx = await startServer();
  owner = await signUp(ctx.server, "owner@example.com", "10.0.0.1");
  admin = new Client(ctx.server, "10.0.0.9");
}, 60_000);
afterAll(() => ctx?.server.close());

let seq = 0;
const guest = () => new Client(ctx.server, `10.1.${seq++ >> 8}.${seq & 255}`);
const post = (code: string, text: string, clientId: string = crypto.randomUUID(), client = guest()) =>
  client.call(`/api/rooms/${code}/comments`, { method: "POST", body: { text, clientId } });
/** 受付の上限に影響されないよう、テストごとに新しいアカウントでルームを作る */
const newRoom = async (settings: object = {}) => {
  const client = await signUp(ctx.server, `u${seq++}@example.com`, `10.2.0.${seq & 255}`);
  const { body: room } = await client.call("/api/my/rooms", { method: "POST", body: { name: "テスト" } });
  if (Object.keys(settings).length) await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { settings: { intervalSec: 0, ...settings } } });
  return { client, room };
};

describe("ログイン", () => {
  test("メールを確認するまでログインできない", async () => {
    const c = guest();
    await c.call("/api/auth/sign-up/email", { method: "POST", body: { email: "new@example.com", password: "correct horse", name: "n" } });
    expect((await c.call("/api/my/rooms")).status).toBe(401);
    expect((await c.call("/api/auth/sign-in/email", { method: "POST", body: { email: "new@example.com", password: "correct horse" } })).status).toBe(403);
  });
  test("登録済みのアドレスかどうかは応答から分からない", async () => {
    const body = { password: "correct horse", name: "n" };
    const a = await guest().call("/api/auth/sign-up/email", { method: "POST", body: { ...body, email: "owner@example.com" } });
    const b = await guest().call("/api/auth/sign-up/email", { method: "POST", body: { ...body, email: "fresh@example.com" } });
    expect(a.status).toBe(b.status);
    expect(Object.keys(a.body)).toEqual(Object.keys(b.body));
  });
  test("パスワードを再設定できる", async () => {
    const c = await signUp(ctx.server, "reset@example.com", "10.0.0.3");
    await c.call("/api/auth/request-password-reset", { method: "POST", body: { email: "reset@example.com", redirectTo: "/reset" } });
    const url = new URL(await lastMailUrl("reset@example.com", 1));
    const redirect = await guest().call(url.pathname + url.search);
    const token = new URL(redirect.headers.get("location")!, "http://localhost").searchParams.get("token");
    expect((await guest().call("/api/auth/reset-password", { method: "POST", body: { token, newPassword: "another horse" } })).status).toBe(200);
    expect((await c.call("/api/my/rooms")).status).toBe(401);
    expect((await guest().call("/api/auth/sign-in/email", { method: "POST", body: { email: "reset@example.com", password: "another horse" } })).status).toBe(200);
  });
  test("別のサイトからの書き込みを断る", async () => {
    expect((await owner.call("/api/my/rooms", { method: "POST", body: { name: "x" }, headers: { origin: "https://evil.example" } })).status).toBe(403);
  });
});

describe("受付できる数", () => {
  test("既定では1個までで、2個目は止まった状態で作られる", async () => {
    const { client, room } = await newRoom();
    expect(room.open).toBe(true);
    expect(isRoomId(room.code)).toBe(true);
    const { body: second } = await client.call("/api/my/rooms", { method: "POST", body: { name: "2個目" } });
    expect(second).toMatchObject({ open: false, code: null });
    const refused = await client.call(`/api/my/rooms/${second.id}`, { method: "PATCH", body: { open: true } });
    expect(refused).toMatchObject({ status: 409, body: { error: "open_limit", openRooms: [{ id: room.id }] } });

    await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { open: false } });
    expect((await client.call(`/api/my/rooms/${second.id}`, { method: "PATCH", body: { open: true } })).body.open).toBe(true);
  });
  test("同時に始めても上限を超えない", async () => {
    const { client, room } = await newRoom();
    await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { open: false } });
    const { body: other } = await client.call("/api/my/rooms", { method: "POST", body: { name: "b" } });
    await client.call(`/api/my/rooms/${other.id}`, { method: "PATCH", body: { open: false } });
    const results = await Promise.all([room.id, other.id].map((id) => client.call(`/api/my/rooms/${id}`, { method: "PATCH", body: { open: true } })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  test("管理者が上限を変えられる", async () => {
    const { client } = await newRoom();
    const email = (await client.call("/api/auth/get-session")).body.user.email;
    const { body } = await admin.call(`/api/admin/users?q=${email}`);
    expect(body.users[0]).toMatchObject({ maxOpenRooms: 1, openRooms: 1 });
    expect((await admin.call(`/api/admin/users/${body.users[0].id}`, { method: "PATCH", body: { maxOpenRooms: 2 } })).status).toBe(204);
    expect((await client.call("/api/my/rooms", { method: "POST", body: { name: "2個目" } })).body.open).toBe(true);
    expect((await client.call("/api/my/rooms", { method: "POST", body: { name: "3個目" } })).body.open).toBe(false);
  });
});

describe("自動停止", () => {
  const age = (id: string, days: number) => ctx.env.DB.prepare('UPDATE "Room" SET "lastActivityAt" = ? WHERE "id" = ?').bind(new Date(Date.now() - days * DAY_MS).toISOString(), id).run();
  test("7日投稿がなければ受付を止めてIDを解放し、画面を切り離す", async () => {
    const { client, room } = await newRoom();
    const active = await newRoom();
    await age(room.id, 7.1);
    await age(active.room.id, 6.9);
    const viewer = await watch(ctx.url, room.code);
    await ctx.worker.scheduled({ cron: "17 * * * *", scheduledTime: new Date() });
    expect(await viewer.closed).toBe(4404);
    expect((await client.call(`/api/my/rooms/${room.id}`)).body).toMatchObject({ open: false, code: null, releaseAt: null });
    expect((await guest().call(`/api/rooms/${room.code}`)).status).toBe(404);
    expect((await active.client.call(`/api/my/rooms/${active.room.id}`)).body.open).toBe(true);

    const reopened = (await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { open: true } })).body;
    expect(isRoomId(reopened.code)).toBe(true);
    expect(reopened.code).not.toBe(room.code);
  });
  test("投稿があれば期限が延びる", async () => {
    const { client, room } = await newRoom();
    await age(room.id, 6);
    expect((await post(room.code, "まだ使っています")).status).toBe(201);
    await expect.poll(async () => (await client.call(`/api/my/rooms/${room.id}`)).body.releaseAt).toBeGreaterThan(Date.now() + 6.9 * DAY_MS);
  });
  test("手動で止めたときはIDを残す", async () => {
    const { client, room } = await newRoom();
    expect((await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { open: false } })).body).toMatchObject({ open: false, code: room.code });
    expect(await post(room.code, "a")).toMatchObject({ status: 409, body: { error: "room_closed" } });
  });
});

describe("投稿と配信", () => {
  test("投稿がつながっている画面に届き、履歴に残る", async () => {
    const { client, room } = await newRoom();
    const viewer = await watch(ctx.url, room.code);
    expect((await viewer.wait(1))[0]).toEqual({ type: "room.state", name: "テスト", open: true });
    expect((await post(room.code, "すごい:cracker:")).status).toBe(201);
    expect((await post(room.code, "👏:clap:")).status).toBe(201);
    const messages = await viewer.wait(3);
    expect(messages[1]).toMatchObject({ type: "comment.created", body: { text: "すごい:cracker:" }, big: false, confetti: true });
    expect(messages[2]).toMatchObject({ body: { text: "👏:clap:" }, big: true });
    const { body } = await client.call(`/api/my/rooms/${room.id}/comments`);
    expect(body.comments.map((x: any) => x.text)).toEqual(["👏:clap:", "すごい:cracker:"]);
    await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { open: false } });
    expect((await viewer.wait(4))[3]).toMatchObject({ type: "room.state", open: false });
    viewer.close();
  });
  test("設定した制限を守る", async () => {
    const { room } = await newRoom({ maxLength: 3, allowEmoji: false, allowStamps: false });
    for (const [text, error] of [["ながすぎる", "too_long"], ["👏", "emoji_not_allowed"], [":star:", "stamp_not_allowed"], [" \n ", "invalid"]]) expect((await post(room.code, text!)).body.error).toBe(error);
    expect((await post(room.code, "よし")).status).toBe(201);
  });
  test("NGワードを止めるか伏せ字にする", async () => {
    const { client, room } = await newRoom({ ngWords: ["ばか"] });
    expect((await post(room.code, "この バ カ")).body.error).toBe("ng_word");
    await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { settings: { ngWords: ["ばか"], ngAction: "mask", intervalSec: 0 } } });
    expect((await post(room.code, "このバカ")).body.text).toBe("この＊＊");
    expect((await post(room.code, "ば:star:か")).body.error).toBe("ng_word");
  });
  test("共通NGワードは設定にかかわらず止める", async () => {
    await admin.call("/api/admin/words", { method: "POST", body: { word: "きんく" } });
    const { room } = await newRoom({ ngAction: "mask" });
    expect((await post(room.code, "キンク")).body.error).toBe("ng_word");
  });
  test("同じ人の連続投稿だけを待たせる", async () => {
    const { room } = await newRoom();
    const me = crypto.randomUUID(), sameIp = guest();
    expect((await post(room.code, "1", me, sameIp)).status).toBe(201);
    const second = await post(room.code, "2", me, sameIp);
    expect(second).toMatchObject({ status: 429, body: { error: "too_fast" } });
    expect(second.body.retryAfterMs).toBeGreaterThan(0);
    expect((await post(room.code, "3", crypto.randomUUID(), sameIp)).status).toBe(201);
  });
  test("IDを作り直すと古いIDは使えなくなる", async () => {
    const { client, room } = await newRoom();
    const viewer = await watch(ctx.url, room.code);
    const { body } = await client.call(`/api/my/rooms/${room.id}/code`, { method: "POST" });
    expect(await viewer.closed).toBe(4404);
    expect((await guest().call(`/api/rooms/${room.code}`)).status).toBe(404);
    expect((await guest().call(`/api/rooms/${body.code}`)).status).toBe(200);
  });
  test("7日を過ぎた履歴は見えない", async () => {
    const { client, room } = await newRoom({ maxLength: 50 });
    await post(room.code, "古い");
    await post(room.code, "新しい");
    const storage = await ctx.worker.getDurableObjectStorage("ROOMS", { name: room.id });
    await storage.exec("UPDATE comments SET at = ? WHERE text = '古い'", Date.now() - 7.01 * DAY_MS);
    expect((await client.call(`/api/my/rooms/${room.id}/comments`)).body.comments.map((x: any) => x.text)).toEqual(["新しい"]);
  });
  test("ルームを消すと履歴も消える", async () => {
    const { client, room } = await newRoom();
    await post(room.code, "消える");
    expect((await client.call(`/api/my/rooms/${room.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await guest().call(`/api/rooms/${room.code}`)).status).toBe(404);
    // 通知を送り終えてから止まるまで1秒ある
    await new Promise((r) => setTimeout(r, 1200));
    expect(await ctx.env.ROOMS.get(ctx.env.ROOMS.idFromName(room.id)).count()).toBe(0);
  });
  test("ping に返事をする", async () => {
    const { room } = await newRoom();
    const ws = new WebSocket(new URL(`/api/rooms/${room.code}/ws`, ctx.url.href.replace(/^http/, "ws")));
    const pong = new Promise((r) => ws.addEventListener("message", (e) => e.data === "pong" && r(true)));
    ws.addEventListener("open", () => ws.send("ping"));
    expect(await pong).toBe(true);
    ws.close();
  });
});

describe("守り", () => {
  test("大文字と小文字が違うIDは別物として扱う", async () => {
    const { room } = await newRoom();
    const swapped = [...room.code as string].map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())).join("");
    expect((await guest().call(`/api/rooms/${swapped}`)).status).toBe(404);
  });
  test("存在しないIDを試し続けると、正しいIDにも答えなくなる", async () => {
    const { room } = await newRoom();
    const attacker = guest();
    for (let i = 0; i < 10; i++) await Promise.all(Array.from({ length: 10 }, () => attacker.call("/api/rooms/AAAAAA")));
    expect(await attacker.call(`/api/rooms/${room.code}`)).toMatchObject({ status: 429, body: { error: "too_many" } });
    expect((await guest().call(`/api/rooms/${room.code}`)).status).toBe(200);
  });
  test("NGワードの中身は参加者に見せない", async () => {
    const { room } = await newRoom({ ngWords: ["ひみつ"] });
    expect(JSON.stringify((await guest().call(`/api/rooms/${room.code}`)).body)).not.toContain("ひみつ");
  });
  test("他人のルームは見ることも変えることもできない", async () => {
    const { room } = await newRoom();
    for (const [path, method, body] of [["", "GET"], ["", "PATCH", { name: "x" }], ["", "DELETE"], ["/code", "POST"], ["/comments", "GET"], ["/comments", "DELETE"]] as const)
      expect((await owner.call(`/api/my/rooms/${room.id}${path}`, { method, body })).status).toBe(404);
    expect((await guest().call(`/api/rooms/${room.code}`)).status).toBe(200);
  });
});

describe("システム管理者", () => {
  test("利用を止めると、ログインもルームも使えなくなる", async () => {
    const { client, room } = await newRoom();
    const email = (await client.call("/api/auth/get-session")).body.user.email;
    const id = (await admin.call(`/api/admin/users?q=${email}`)).body.users[0].id;
    const viewer = await watch(ctx.url, room.code);
    await admin.call(`/api/admin/users/${id}`, { method: "PATCH", body: { suspended: true } });
    expect(await viewer.closed).toBe(4404);
    expect((await client.call("/api/my/rooms")).status).toBe(401);
    expect((await guest().call("/api/auth/sign-in/email", { method: "POST", body: { email, password: "correct horse" } })).status).toBe(403);
    await admin.call(`/api/admin/users/${id}`, { method: "PATCH", body: { suspended: false } });
    expect((await guest().call("/api/auth/sign-in/email", { method: "POST", body: { email, password: "correct horse" } })).status).toBe(200);
  });
  test("止めたルームを作成者は再開できない", async () => {
    const { client, room } = await newRoom();
    await admin.call(`/api/admin/rooms/${room.id}`, { method: "PATCH", body: { suspended: true } });
    expect((await client.call(`/api/my/rooms/${room.id}`, { method: "PATCH", body: { open: true } })).body.error).toBe("suspended");
    const { body } = await admin.call("/api/admin/logs");
    expect(body.logs[0]).toMatchObject({ actor: "admin@example.com", action: "ルームを停止" });
  });
  test("アカウントを消すと、ルームと記録のメールアドレスも消える", async () => {
    const { client, room } = await newRoom();
    const email = (await client.call("/api/auth/get-session")).body.user.email;
    const id = (await admin.call(`/api/admin/users?q=${email}`)).body.users[0].id;
    await admin.call(`/api/admin/users/${id}`, { method: "PATCH", body: { maxOpenRooms: 2 } });
    const viewer = await watch(ctx.url, room.code);
    expect((await admin.call(`/api/admin/users/${id}`, { method: "DELETE" })).status).toBe(204);
    expect(await viewer.closed).toBe(4404);
    expect((await client.call("/api/my/rooms")).status).toBe(401);
    expect((await guest().call(`/api/rooms/${room.code}`)).status).toBe(404);
    expect(JSON.stringify((await admin.call("/api/admin/logs")).body)).not.toContain(email);
  });
});

describe("問い合わせ", () => {
  const send = (raw: string, to = "contact@bolide3.mogami.dev") => ctx.worker.email({ from: "taro@example.com", to, raw: raw.replaceAll("\n", "\r\n") });
  const mails = async (q = "") => (await admin.call(`/api/admin/mails?q=${encodeURIComponent(q)}`)).body.mails;
  const head = (subject: string) => `From: =?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode("太郎")))}?= <taro@example.com>\nTo: contact@bolide3.mogami.dev\nMessage-ID: <${crypto.randomUUID()}@example.com>\nSubject: ${subject}\nMIME-Version: 1.0\n`;

  test("届いたメールを管理者だけが読める", async () => {
    await send(`${head("plain")}Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: base64\n\n${Buffer.from("使いかたを教えてください").toString("base64")}\n`);
    const [mail] = await mails("plain");
    expect(mail).toMatchObject({ fromAddress: "taro@example.com", fromName: "太郎", subject: "plain", read: false, attachments: [] });
    expect((await admin.call(`/api/admin/mails/${mail.id}`)).body.text).toBe("使いかたを教えてください");
    const { unread } = (await admin.call("/api/admin/me")).body;
    await admin.call(`/api/admin/mails/${mail.id}`, { method: "PATCH", body: { read: true } });
    expect((await admin.call("/api/admin/me")).body.unread).toBe(unread - 1);
    expect((await admin.call(`/api/admin/mails/${mail.id}`, { method: "DELETE" })).status).toBe(204);
    expect(await mails("plain")).toEqual([]);
  });
  test("HTMLだけのメールは文字にし、添付は名前だけ残す", async () => {
    await send(`${head("html")}Content-Type: multipart/mixed; boundary=b\n\n--b\nContent-Type: text/html\n\n<style>p{}</style><p>hello<br>world &amp; you</p><script>alert(1)</script>\n--b\nContent-Type: application/pdf; name="a.pdf"\nContent-Disposition: attachment; filename="a.pdf"\nContent-Transfer-Encoding: base64\n\nAAAA\n--b--\n`);
    const [mail] = await mails("html");
    expect(mail.attachments).toEqual(["a.pdf"]);
    expect((await admin.call(`/api/admin/mails/${mail.id}`)).body.text).toBe("hello\nworld & you");
  });
  test("ほかの宛先は受け取らない", async () => {
    const before = (await mails()).length;
    await send(`${head("other")}\nx\n`, "other@bolide3.mogami.dev").catch(() => {});
    expect((await mails()).length).toBe(before);
  });
});

test("期限を過ぎた記録を消す", async () => {
  const { DB } = ctx.env;
  const old = new Date(Date.now() - 366 * DAY_MS).toISOString();
  await DB.batch([
    DB.prepare("INSERT INTO ContactMail (id, fromAddress, fromName, subject, text, receivedAt) VALUES ('old', 'a', '', '', '', ?)").bind(old),
    DB.prepare("INSERT INTO AuditLog (id, actor, action, target, createdAt) VALUES ('old', 'a', 'b', 'c', ?)").bind(old),
  ]);
  await ctx.worker.scheduled({ cron: "17 * * * *" });
  const { results } = await DB.prepare("SELECT id FROM ContactMail WHERE id = 'old' UNION SELECT id FROM AuditLog WHERE id = 'old'").all();
  expect(results).toEqual([]);
  expect((await owner.call("/api/my/rooms")).status).toBe(200);
});
