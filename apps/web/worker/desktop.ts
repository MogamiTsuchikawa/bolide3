import { fail, type Ctx } from "./http.ts";

const CACHE = { cacheEverything: true, cacheTtlByStatus: { "200-299": 300, "404": 60, "500-599": 0 } };

/**
 * デスクトップアプリが新しい版を調べる先。この URL は配布したアプリに埋め込まれるため変えない。
 * 失敗を返すと、アプリは予備の URL (GitHub) を見る。中身の署名はアプリが検証する。
 */
export const latestDesktop = async (c: Ctx) => {
  if (!c.env.DESKTOP_UPDATES) return fail(c, "not_found");
  try {
    const response = await fetch(c.env.DESKTOP_UPDATES, { cf: CACHE, signal: AbortSignal.timeout(8000) });
    // 公開した版がまだない
    if (response.status === 404) return c.body(null, 204);
    if (response.ok) return c.json(await response.json<object>());
    console.error("更新情報を取得できませんでした", response.status);
  } catch (error) {
    console.error("更新情報を取得できませんでした", error);
  }
  return c.json({ error: "upstream" }, 502);
};
