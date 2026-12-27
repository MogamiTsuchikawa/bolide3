import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createTestHarness, type TestHarness } from "wrangler";
import type { AppEnv } from "../worker/env.ts";

export const ORIGIN = "http://localhost";
const root = fileURLToPath(new URL("..", import.meta.url));

export const startServer = async (vars: Record<string, string> = {}) => {
  mkdirSync(`${root}/dist/client`, { recursive: true });
  const server = createTestHarness({
    root,
    workers: [{
      configPath: "./test/wrangler.jsonc",
      vars: { APP_URL: ORIGIN, ...vars },
      secrets: { BETTER_AUTH_SECRET: "test-only-secret-test-only-secret", DEV_ADMIN_EMAIL: "admin@example.com", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" },
    }],
  });
  const { url } = await server.listen();
  const worker = server.getWorker<AppEnv>();
  await worker.applyD1Migrations("DB");
  return { server, worker, url, env: (await worker.getEnv()) as AppEnv };
};

type Init = { method?: string; body?: unknown; headers?: Record<string, string> };
/** Cookie を覚えておく、画面の代わりの呼び出し役 */
export class Client {
  private cookies = new Map<string, string>();
  private server: TestHarness;
  readonly ip: string;
  constructor(server: TestHarness, ip: string) {
    this.server = server;
    this.ip = ip;
  }

  async call<T = any>(path: string, { method = "GET", body, headers = {} }: Init = {}): Promise<{ status: number; body: T; headers: Headers }> {
    const response = await this.server.fetch(`${ORIGIN}${path}`, {
      method,
      redirect: "manual",
      headers: {
        "cf-connecting-ip": this.ip, origin: ORIGIN, ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") } : {}), ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = ""] = cookie.split(";");
      const at = pair.indexOf("=");
      this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await response.text();
    return { status: response.status, body: (text.startsWith("{") ? JSON.parse(text) : text) as T, headers: response.headers as unknown as Headers };
  }
}

/** 手元ではメールは送られず、宛先と本文のファイル名が console に出る。それを覚えておき、確認用のURLを取り出す */
const mails: { to: string; file: string }[] = [];
const log = console.log;
console.log = (...args: unknown[]) => {
  const text = args.join(" ");
  const to = /^To: (\S+)/m.exec(text)?.[1], file = /^Text: (.+)$/m.exec(text)?.[1];
  if (to && file) mails.push({ to, file });
  else log(...args);
};
export const lastMailUrl = async (to: string, skip = 0): Promise<string> => {
  for (let i = 0; i < 60; i++) {
    const found = mails.filter((m) => m.to === to).slice(skip).at(-1);
    if (found) return /https?:\/\/\S+/.exec(readFileSync(found.file, "utf8"))![0];
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`${to} 宛てのメールが見つかりません`);
};

export const signUp = async (server: TestHarness, email: string, ip: string): Promise<Client> => {
  const client = new Client(server, ip);
  const created = await client.call("/api/auth/sign-up/email", { method: "POST", body: { email, password: "correct horse", name: email } });
  if (created.status !== 200) throw new Error(`登録に失敗: ${JSON.stringify(created)}`);
  const url = new URL(await lastMailUrl(email));
  await client.call(url.pathname + url.search);
  return client;
};

export type Viewer = { messages: any[]; closed: Promise<number>; close: () => void; wait: (count: number) => Promise<any[]> };
export const watch = (base: URL, code: string): Promise<Viewer> =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(new URL(`/api/rooms/${code}/ws`, base.href.replace(/^http/, "ws")));
    const messages: any[] = [];
    const closed = new Promise<number>((r) => {
      ws.addEventListener("close", (e) => r(e.code));
      ws.addEventListener("message", (e) => { if (e.data === '{"type":"room.gone"}') r(4404); });
    });
    ws.addEventListener("message", (e) => messages.push(e.data === "pong" ? "pong" : JSON.parse(String(e.data))));
    ws.addEventListener("error", () => reject(new Error("接続できません")));
    ws.addEventListener("open", () => resolve({
      messages, closed, close: () => ws.close(),
      wait: async (count) => {
        for (let i = 0; i < 100 && messages.length < count; i++) await new Promise((r) => setTimeout(r, 20));
        return messages;
      },
    }));
  });
