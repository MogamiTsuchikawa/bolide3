import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { RoomConnection, retryDelay, roomSocketUrl, type ConnectionState } from "../src/connection.ts";
import { flowOptions, isCheckDue, parseSettings, rememberRoom } from "../src/settings.ts";
import { createManifest } from "../scripts/manifest.ts";

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState: 0 | 1 | 2 | 3 = 1;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor(readonly url: string) { FakeSocket.all.push(this); }
  send(data: string) { this.sent.push(data); }
  close() { this.readyState = 3; }
  say(message: unknown) { this.onmessage?.({ data: typeof message === "string" ? message : JSON.stringify(message) }); }
}
const last = () => FakeSocket.all.at(-1)!;
const STATE = { type: "room.state", name: "授業", open: true };

describe("ルームへの接続", () => {
  let states: ConnectionState[], comments: string[], connection: RoomConnection;
  const connect = (id = "A3K7mN") => { connection = new RoomConnection("https://example.com/", id, { onState: (s) => states.push(s), onComment: (c) => comments.push(c.body.text) }, (url) => new FakeSocket(url)); };
  beforeEach(() => { vi.useFakeTimers(); FakeSocket.all = []; states = []; comments = []; });
  afterEach(() => { connection.close(); vi.useRealTimers(); });

  test("接続してコメントを受け取る", () => {
    connect();
    expect(last().url).toBe("wss://example.com/api/rooms/A3K7mN/ws");
    last().onopen!(); last().say(STATE);
    last().say({ type: "comment.created", id: "1", body: { text: "やあ" }, big: false, confetti: true });
    last().say("壊れたデータ"); last().say({ type: "unknown" });
    expect(states.at(-1)).toEqual({ status: "online", name: "授業", open: true });
    expect(comments).toEqual(["やあ"]);
  });
  test("切れたら間隔をのばしながらつなぎ直し、戻ったら最初の間隔に戻る", () => {
    connect(); last().say(STATE); last().onclose!({ code: 1006 });
    expect(states.at(-1)).toEqual({ status: "retrying", name: "授業" });
    vi.advanceTimersByTime(600); expect(FakeSocket.all).toHaveLength(2);
    last().onclose!({ code: 1006 }); vi.advanceTimersByTime(400); expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(700); expect(FakeSocket.all).toHaveLength(3);
    last().say(STATE); expect(states.at(-1)?.status).toBe("online");
    expect(retryDelay(50, 1)).toBe(15_000);
  });
  test.each([[4404, "not_found"], [4429, "blocked"]])("%i で閉じられたら、つなぎ直さない", (code, status) => {
    connect(); last().onclose!({ code }); vi.advanceTimersByTime(60_000);
    expect(states.at(-1)).toEqual({ status }); expect(FakeSocket.all).toHaveLength(1);
  });
  test("IDが解放されたら、切断を待たずに終える", () => {
    connect(); last().say(STATE); last().say({ type: "room.gone" }); vi.advanceTimersByTime(60_000);
    expect(states.at(-1)).toEqual({ status: "not_found" }); expect(FakeSocket.all).toHaveLength(1);
  });
  test("ping に返事がなければつなぎ直す", () => {
    connect(); last().onopen!(); last().say(STATE);
    vi.advanceTimersByTime(25_000); expect(last().sent).toEqual(["ping"]);
    last().say("pong"); vi.advanceTimersByTime(25_000); expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(25_000); expect(states.at(-1)?.status).toBe("retrying");
    vi.advanceTimersByTime(1000); expect(FakeSocket.all).toHaveLength(2);
  });
  test("閉じたあとは何もしない", () => {
    connect(); const socket = last(); connection.close(); vi.advanceTimersByTime(60_000);
    expect(socket.readyState).toBe(3); expect(FakeSocket.all).toHaveLength(1);
  });
  test("IDが足りなければつながない", () => { connect("A3K"); expect(FakeSocket.all).toHaveLength(0); expect(states).toEqual([{ status: "idle" }]); });
  test("開発用の http は ws にする", () => expect(roomSocketUrl("http://localhost:5193", "A3K7mN")).toBe("ws://localhost:5193/api/rooms/A3K7mN/ws"));
});

describe("設定", () => {
  test("壊れた項目だけを既定値に戻す", () => {
    expect(parseSettings({ sec: 5, lanes: "x", colors: ["red;"], roomId: "000000" })).toMatchObject({ sec: 5, lanes: 8, roomId: "", onboarded: false });
    for (const bad of [null, 1, "x", []]) expect(parseSettings(bad).colors.length).toBeGreaterThan(0);
  });
  test("最近のルームは重複なしで5件まで", () => {
    let s = parseSettings({});
    for (const id of ["A3K7mA", "A3K7mC", "A3K7mD", "A3K7mE", "A3K7mF", "A3K7mG", "A3K7mC"]) s = rememberRoom(s, id, id);
    expect(s.recent.map((r) => r.id)).toEqual(["A3K7mC", "A3K7mG", "A3K7mF", "A3K7mE", "A3K7mD"]);
  });
  test("文字の大きさは画面の高さに合わせる", () => expect(flowOptions(parseSettings({}), 1000).size).toBe(60));
});

describe("更新", () => {
  test("起動時と1日ごとに調べる", () => {
    const day = 86_400_000, now = 10 * day;
    expect(isCheckDue(null, now)).toBe(true);
    expect(isCheckDue(now - day + 1, now)).toBe(false);
    expect(isCheckDue(now - day, now)).toBe(true);
    expect(isCheckDue(now + 2 * day, now)).toBe(true);
  });

  const input = { version: "0.2.0", notes: "直しました\n", date: new Date(0), downloads: "https://example.com/releases/download" };
  test("Mac はどちらのCPUにも同じファイルを配る", () => {
    const mac = { name: "a.app.tar.gz", signature: "sig-mac\n" }, windows = { name: "b.exe", signature: "sig-win" };
    const { platforms, ...rest } = createManifest({ ...input, mac, windows });
    expect(rest).toEqual({ version: "0.2.0", notes: "直しました", pub_date: "1970-01-01T00:00:00.000Z" });
    const entry = { url: "https://example.com/releases/download/desktop-v0.2.0/a.app.tar.gz", signature: "sig-mac" };
    expect(platforms).toEqual({ "darwin-aarch64": entry, "darwin-x86_64": entry, "windows-x86_64": { url: "https://example.com/releases/download/desktop-v0.2.0/b.exe", signature: "sig-win" } });
  });
  test("署名のないファイルは配らない", () => {
    expect(() => createManifest({ ...input, windows: { name: "b.exe", signature: "" } })).toThrow();
  });
});
