import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { legal, site } from "./site.config.ts";

// JavaScript が動かないときの案内にも、規約と連絡先を入れる
const noscript: Plugin = {
  name: "site-noscript",
  transformIndexHtml: (html) => html.replace("<!--site-->", [
    legal.terms && `<a href="${legal.terms}">利用規約</a>`,
    legal.privacy && `<a href="${legal.privacy}">プライバシーポリシー</a>`,
    site.contact && `お問い合わせ: ${site.contact}`,
  ].filter(Boolean).join(" ")),
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), noscript, ...(mode === "test" ? [] : [cloudflare()])],
  server: { port: 5193, strictPort: true },
}));
