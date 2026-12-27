import { beforeAll, expect, test, vi } from "vitest";

let mod: typeof import("../src/analytics.ts");
beforeAll(async () => { vi.stubGlobal("window", {}); vi.stubGlobal("document", { createElement: () => ({}), head: { append: () => {} } }); mod = await import("../src/analytics.ts"); });

test("ルームIDとルームの番号は、画面の種類に置き換える", () => {
  expect(mod.pageFor("/A3K7mN")).toEqual({ path: "/post", title: "投稿" });
  expect(mod.pageFor("/rooms/3f0c")).toEqual({ path: "/rooms/settings", title: "ルームの設定" });
  expect(mod.pageFor("/taro@example.com")?.path).toBe("/not-found");
});
test("管理画面とパスワードの再設定は計測しない", () => {
  expect(mod.pageFor("/admin")).toBeNull();
  expect(mod.pageFor("/reset")).toBeNull();
});
test("参照元はサイト名だけを送る", () => {
  expect(mod.referrerFor("https://example.com/path?q=1", "https://bolide3.mogami.dev")).toBe("https://example.com");
  expect(mod.referrerFor("https://bolide3.mogami.dev/A3K7mN", "https://bolide3.mogami.dev")).toBe("");
  expect(mod.referrerFor("", "https://bolide3.mogami.dev")).toBe("");
});
test("読み込む前に送る値をすべて決め、無視される config は使わない", () => {
  const O = "https://bolide3.mogami.dev";
  mod.record("G-TEST", mod.pageFor("/A3K7mN")!, O, `${O}/A3K7mN`);
  mod.record("G-TEST", mod.pageFor("/login")!, O, "");
  const calls = (window as unknown as { dataLayer: IArguments[] }).dataLayer.map((c) => [...c]);
  expect(calls.map((c) => c[0])).toEqual(["consent", "set", "js", "event", "set", "event"]);
  expect(calls[1]![1]).toMatchObject({ page_location: `${O}/post`, page_title: "投稿", page_referrer: "", send_page_view: false });
  expect(JSON.stringify(calls)).not.toContain("A3K7mN");
});
