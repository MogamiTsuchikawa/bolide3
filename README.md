# bolide3

発表の画面にコメントを流すサービスです。参加する人は、ブラウザーでルームIDを入れるだけで投稿できます。

- 公式のサービス: https://bolide3.mogami.dev
- `apps/web`: Web 画面と API (Cloudflare Workers、Hono、React、D1、Prisma)
- `apps/desktop`: 画面にコメントを重ねるアプリ (Tauri、React)。Mac と Windows 向け
- 設計と運用: [docs/plan.md](docs/plan.md)、自動更新と配布: [docs/auto-update.md](docs/auto-update.md)

公式のデスクトップアプリは、起動時と24時間ごとに、新しい版があるかを bolide3.mogami.dev に問い合わせます (発表中を除く)。つながらないときと、更新をダウンロードするときは、GitHub に接続します。更新は、利用者がボタンを押したときだけ始まります。

## 自分で運営する

自分の Cloudflare アカウントで動かせます。有料プランと、Cloudflare で管理しているドメインが必要です。公式のサービスとは別のものになるため、利用者からの問い合わせは、運営する人が受けてください。

1. `apps/web/site.config.ts` の値を、自分のドメイン、メールアドレス、規約のURLに変える。`contact`、`terms`、`privacy` は `null` にすると画面に出ません。`analytics` は Google アナリティクス 4 の測定IDで、`null` にすると計測しません。`apps/web/src/pages/Legal.tsx` の規約は公式のサービス専用で、ほかのドメインでは表示されません
2. `apps/web/cloudflare.config.ts` の `accountId`、D1 の `id`、`ACCESS_TEAM_DOMAIN`、`ACCESS_AUD` を自分のものに変える。`ACCESS_AUD` を空にすると、管理画面には誰も入れません
3. `apps/web/package.json` の `db:local` と `db:remote` にある D1 の ID を変える
4. Cloudflare で送信用のドメインと、問い合わせ先のメールの受信を有効にする
5. `BETTER_AUTH_SECRET`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET` を登録する。手順は [docs/plan.md](docs/plan.md) の「本番環境」にあります
6. デスクトップアプリは、`VITE_SERVER_URL` に自分のURLを入れ、`apps/desktop/src-tauri/tauri.conf.json` の `connect-src` のドメインも変えてビルドする。この方法でビルドしたアプリは、自動では更新されない。自動更新も使うなら、`tauri.release.conf.json` の公開鍵と更新先、`apps/web/site.config.ts` の `desktopUpdates` を自分のものに変える。`desktopUpdates` を `null` にすると、トップページにダウンロードの案内を出しません

## ライセンス

[MIT](LICENSE)
