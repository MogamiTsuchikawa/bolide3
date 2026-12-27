import { isRoomId } from "@bolide3/shared";
import { useEffect } from "react";
import { useLocation } from "wouter";
import { analytics, site } from "../site.config.ts";

const NAMES: Record<string, string> = { "/": "トップ", "/terms": "利用規約", "/privacy": "プライバシーポリシー", "/login": "ログイン", "/rooms": "ルーム一覧" };

/** Google に送ってよい形にした画面の種類。ルームID、ルーム名、URLの付属情報は含めない。null の画面は計測しない */
export const pageFor = (path: string): { path: string; title: string } | null => {
  if (path === "/admin" || path === "/reset") return null;
  if (NAMES[path]) return { path, title: NAMES[path] };
  if (path.startsWith("/rooms/")) return { path: "/rooms/settings", title: "ルームの設定" };
  if (isRoomId(path.slice(1))) return { path: "/post", title: "投稿" };
  return { path: "/not-found", title: "ページが見つかりません" };
};

/** 参照元はサイト名だけにする。自分のサイトの中の移動は、ルームIDを含むことがあるので送らない */
export const referrerFor = (referrer: string, own: string): string => {
  const origin = URL.canParse(referrer) ? new URL(referrer).origin : "";
  return origin === own ? "" : origin;
};

type Page = { path: string; title: string };
type Queue = { dataLayer?: unknown[] };
// gtag.js は配列ではなく arguments の形だけを受け取る
function gtag(..._args: unknown[]) { ((window as unknown as Queue).dataLayer ??= []).push(arguments); }

let started = false;
/**
 * gtag.js は読み込まれるとすぐ、開いている画面のURLとタイトルを自分で送り、あとから渡した config は無視する。
 * ルームIDが送られないよう、必ず先に set で値をすべて決め、config は使わない。
 */
export const record = (id: string, page: Page, origin: string, referrer: string) => {
  const shown = { page_location: origin + page.path, page_title: page.title, page_referrer: referrerFor(referrer, origin) };
  if (started) gtag("set", shown);
  else {
    started = true;
    gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
    gtag("set", { ...shown, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, cookie_domain: site.domain, cookie_flags: "SameSite=Lax;Secure" });
    gtag("js", new Date());
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(script);
  }
  gtag("event", "page_view", shown);
};

export const useAnalytics = () => {
  const [path] = useLocation();
  useEffect(() => {
    const page = pageFor(path);
    // 手元の開発環境では計測しない
    if (analytics && page && location.hostname === site.domain) record(analytics, page, location.origin, document.referrer);
  }, [path]);
};
