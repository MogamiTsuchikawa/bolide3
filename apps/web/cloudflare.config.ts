import { bindings, defineConfig, exports, triggers } from "cf/config";
import { site } from "./site.config.ts";

// 本番の設定。test/wrangler.jsonc は自動テスト専用なので、束縛を増やしたら両方に足す
export default defineConfig(({ mode }) => {
  const local = mode === "development";
  return {
    accountId: "eb49609efae5ff3e2edc5d302305d3c3",
    worker: {
      name: "bolide3",
      entrypoint: "worker/index.ts",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      // Access を通らない入口を残さない
      workersDev: false,
      previewUrls: false,
      domains: [site.domain],
      assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
      triggers: [triggers.scheduled({ schedule: "17 * * * *" }), ...(site.contact ? [triggers.email({ addresses: [site.contact] })] : [])],
      observability: { enabled: true },
      env: {
        APP_URL: bindings.text(local ? "http://localhost:5193" : `https://${site.domain}`),
        MAIL_FROM: bindings.text(site.mailFrom),
        CONTACT_EMAIL: bindings.text(site.contact ?? ""),
        DESKTOP_UPDATES: bindings.text(site.desktopUpdates ?? ""),
        // Cloudflare Access のチームドメインと Application Audience。空のあいだは誰も管理画面に入れない
        ACCESS_TEAM_DOMAIN: bindings.text("https://mogami.cloudflareaccess.com"),
        ACCESS_AUD: bindings.text("c8910681bac9dfd024b859b2fc84de36f66a754dbb205725de69d6beb0a5f578"),
        BETTER_AUTH_SECRET: bindings.secret(),
        // 手元では .dev.vars のメールアドレスで管理画面に入る。Google ログインは本番だけで使う
        ...(local ? { DEV_ADMIN_EMAIL: bindings.secret() } : { GOOGLE_CLIENT_ID: bindings.secret(), GOOGLE_CLIENT_SECRET: bindings.secret() }),
        DB: bindings.d1({ name: "bolide3", id: "4e6afe4d-ec17-4aac-9a1b-797d8896d758" }),
        EMAIL: bindings.sendEmail({ allowedSenderAddresses: [site.mailFrom] }),
        ROOMS: bindings.durableObject({ worker: "bolide3", exportName: "RoomObject" }),
        GUARDS: bindings.durableObject({ worker: "bolide3", exportName: "GuardObject" }),
        AUTH_LIMIT: bindings.rateLimit({ namespace: "3001", simple: { limit: 30, period: 60 } }),
        // 教室などでは大勢が同じIPを使うため、投稿の上限は大きめにする
        POST_LIMIT: bindings.rateLimit({ namespace: "3002", simple: { limit: 1200, period: 60 } }),
      },
      exports: {
        RoomObject: exports.durableObject({ storage: "sqlite" }),
        GuardObject: exports.durableObject({ storage: "sqlite" }),
      },
    },
  };
});
