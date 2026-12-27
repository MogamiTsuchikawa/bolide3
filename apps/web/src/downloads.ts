export type Downloads = { version: string; mac: string; windows: string };
type Manifest = { version: string; platforms: Partial<Record<string, { url: string }>> };

/**
 * アプリの更新情報から、最初に入れる人向けのファイルの場所を作る。
 * Mac は更新用 (.app.tar.gz) と最初に入れる用 (.dmg) が別で、名前は拡張子だけが違う (apps/desktop/scripts/release.ts)。
 */
export const downloadsFrom = ({ version, platforms }: Manifest): Downloads => {
  const mac = platforms["darwin-aarch64"]?.url, windows = platforms["windows-x86_64"]?.url;
  if (!mac?.endsWith(".app.tar.gz") || !windows?.endsWith(".exe")) throw new Error("更新情報に配布ファイルがありません");
  return { version, mac: mac.replace(/\.app\.tar\.gz$/, ".dmg"), windows };
};

/** 公開した版がまだなければ null */
export const loadDownloads = async (): Promise<Downloads | null> => {
  const response = await fetch("/api/desktop/latest.json");
  if (response.status === 204) return null;
  if (!response.ok) throw new Error(`更新情報を取得できませんでした (${response.status})`);
  return downloadsFrom(await response.json());
};
