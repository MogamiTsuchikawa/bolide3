/**
 * 配布するファイルを手元の Mac で作り、release/<版>/ に集める。公開はしない。
 *   APPLE_SIGNING_IDENTITY="証明書の名前" npm run release -w @bolide3/desktop [-- mac | windows]
 * 準備と公開の手順は docs/auto-update.md
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createManifest, tagOf, type Artifact } from "./manifest.ts";

const root = join(import.meta.dirname, "..");
const stop = (message: string): never => { console.error(message); process.exit(1); };
const read = (path: string) => readFileSync(join(root, path), "utf8");

const only = process.argv[2];
if (only && only !== "mac" && only !== "windows") stop(`「${only}」は指定できません。mac か windows を指定してください。`);
const { version } = JSON.parse(read("package.json")) as { version: string };
const { plugins } = JSON.parse(read("src-tauri/tauri.release.conf.json")) as { plugins: { updater: { endpoints: string[] } } };
const downloads = plugins.updater.endpoints.find((url) => url.endsWith("/latest/download/latest.json"))?.replace("/latest/download/latest.json", "/download")
  ?? stop("tauri.release.conf.json に GitHub の更新先がありません。");

const notesFile = `release-notes/${version}.md`;
if (!existsSync(join(root, notesFile))) stop(`apps/desktop/${notesFile} に、変わったところを書いてください。アプリの更新画面に出ます。`);
if (only !== "windows" && !process.env.APPLE_SIGNING_IDENTITY) stop("APPLE_SIGNING_IDENTITY に、Mac 版の署名に使う証明書の名前を入れてください。");

const key = process.env.TAURI_SIGNING_PRIVATE_KEY ?? join(homedir(), ".tauri/bolide3.key");
const password = process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD
  ?? execFileSync("security", ["find-generic-password", "-s", "bolide3-updater", "-w"], { encoding: "utf8" }).trim();
const env = {
  ...process.env,
  TAURI_SIGNING_PRIVATE_KEY: key,
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: password,
  // Windows 版を Mac で作るための道具 (Homebrew の llvm と lld)
  PATH: `/opt/homebrew/opt/llvm/bin:/opt/homebrew/opt/lld/bin:${process.env.PATH}`,
};

const out = join(root, "release", version);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const build = (target: string, bundles: string, ...args: string[]) =>
  execFileSync("npx", ["tauri", "build", "--target", target, "--bundles", bundles, "--config", "src-tauri/tauri.release.conf.json", ...args], { cwd: root, env, stdio: "inherit" });
/** 配布するファイルを集める。版の番号がないファイルには付けておく */
const collect = (target: string, path: string, name: string) => {
  copyFileSync(join(root, "src-tauri/target", target, "release/bundle", path), join(out, name));
  return name;
};
const signed = (target: string, path: string, name: string): Artifact =>
  ({ name: collect(target, path, name), signature: read(`src-tauri/target/${target}/release/bundle/${path}.sig`) });

let mac: Artifact | undefined, windows: Artifact | undefined;
if (only !== "windows") {
  const target = "universal-apple-darwin";
  build(target, "app,dmg");
  // 公証のない dmg に署名があると、dmg とアプリの両方で警告が出る。変換して dmg の署名だけを外し、アプリの1回で済ませる。
  // 公証を受けるようになったら、変換せずにそのまま配る。
  // トップページは、更新用のファイル名から dmg の名前を作る (apps/web/src/downloads.ts)
  execFileSync("hdiutil", ["convert", "-quiet", join(root, "src-tauri/target", target, `release/bundle/dmg/bolide3_${version}_universal.dmg`), "-format", "UDZO", "-o", join(out, `bolide3_${version}_mac.dmg`)], { stdio: "inherit" });
  mac = signed(target, "macos/bolide3.app.tar.gz", `bolide3_${version}_mac.app.tar.gz`);
}
if (only !== "mac") {
  const target = "x86_64-pc-windows-msvc";
  build(target, "nsis", "--runner", "cargo-xwin");
  windows = signed(target, `nsis/bolide3_${version}_x64-setup.exe`, `bolide3_${version}_windows-setup.exe`);
}
writeFileSync(join(out, "latest.json"), `${JSON.stringify(createManifest({ version, notes: read(notesFile), date: new Date(), downloads, mac, windows }), null, 2)}\n`);

console.log(`\napps/desktop/release/${version} に作りました。実機で確かめてから、次のコマンドで下書きを作ります。
gh release create ${tagOf(version)} --draft --title "bolide3 ${version}" --notes-file apps/desktop/${notesFile} apps/desktop/release/${version}/*`);
if (only) console.log(`${only} 版だけの latest.json です。このまま公開すると、もう片方の利用者は更新を確認できなくなります。`);
