/** アプリが読む更新情報 (latest.json)。署名は .sig ファイルの中身をそのまま入れる */
export type Artifact = { name: string; signature: string };
type Input = { version: string; notes: string; date: Date; downloads: string; mac?: Artifact; windows?: Artifact };

export const tagOf = (version: string) => `desktop-v${version}`;

export const createManifest = ({ version, notes, date, downloads, mac, windows }: Input) => {
  const entry = ({ name, signature }: Artifact) => {
    if (!signature.trim()) throw new Error(`${name} の署名が空です。`);
    return { url: `${downloads}/${tagOf(version)}/${encodeURIComponent(name)}`, signature: signature.trim() };
  };
  return {
    version,
    notes: notes.trim(),
    pub_date: date.toISOString(),
    platforms: {
      // Mac 版は、どちらのCPUでも動く1つのファイル
      ...(mac && { "darwin-aarch64": entry(mac), "darwin-x86_64": entry(mac) }),
      ...(windows && { "windows-x86_64": entry(windows) }),
    },
  };
};
