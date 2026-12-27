import { expect, test } from "vitest";
import { createManifest } from "../../desktop/scripts/manifest.ts";
import { downloadsFrom } from "../src/downloads.ts";

const base = "https://github.com/MogamiTsuchikawa/bolide3/releases/download";
const input = {
  version: "0.2.0", notes: "", date: new Date(0), downloads: base,
  mac: { name: "bolide3_0.2.0_mac.app.tar.gz", signature: "a" },
  windows: { name: "bolide3_0.2.0_windows-setup.exe", signature: "b" },
};

test("更新情報から、最初に入れる人向けのファイルの場所を作る", () => {
  expect(downloadsFrom(createManifest(input))).toEqual({
    version: "0.2.0",
    mac: `${base}/desktop-v0.2.0/bolide3_0.2.0_mac.dmg`,
    windows: `${base}/desktop-v0.2.0/bolide3_0.2.0_windows-setup.exe`,
  });
});
test("片方の OS しかない更新情報では、壊れたボタンを出さない", () => {
  expect(() => downloadsFrom(createManifest({ ...input, windows: undefined }))).toThrow();
});
