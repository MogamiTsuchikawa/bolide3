# bolide3 開発計画

最終更新: 2026-12-27。調査の根拠は [research.md](research.md)、画面モックは [mock/](mock/) にあります。

## 決定事項

| 項目 | 内容 |
|---|---|
| Desktop | Tauri 2 + React + Vite。Mac (universal) と Windows (x64 / arm64) |
| Web / API | Hono + React + Vite を1つの Cloudflare Worker で配信。有料プラン |
| DB | D1 + Prisma 7 系に固定 (Prisma 8 は D1 未対応) |
| 認証 | ルーム作成者だけログインが必要。Google またはメール / パスワード (Better Auth) |
| 参加者と Desktop | ルームIDだけで使える。ログイン不要 |
| ルームID | 6文字。34種類の文字から作る (下記) |
| メール | Cloudflare Email Sending。送信元は `noreply@bolide3.mogami.dev` |
| コメント履歴 | 7日間保存し、自動で削除 |
| 受付できるルーム | 1アカウント1個まで。システム管理者画面でアカウントごとに変えられる |
| 自動停止 | 7日間コメントがなければ受付を止め、IDを解放する |
| NGワード | 標準は送信を止めて本人に知らせる。伏せ字にも変えられる |
| 互換性 | デジクリとカスタムURLへの接続は引き継がない |
| システム管理者画面 | Cloudflare Access で保護 |
| 流せるもの | 文字、絵文字、動くスタンプ (クラッカーを含む) |
| デザイン | Web と Desktop の両方を Windows 98 風にする。文字は OS 標準のフォント |
| Desktop の案内 | 初回の案内、メイン画面の使いかた、ヘルプの3つを用意 |

## ルームID

- 使う文字: `ACDEFGHJKLMNPQRTUVWXYadefhmnrty347` (34文字)
- 組み合わせ: 34^6 = 1,544,804,416 (約15億)。大文字と小文字を区別する
- 稼働中のルームが1,000件なら、平均約154万回の試行でどれかに当たる。UUIDより推測されやすいため、次を必ず入れる
  - ID の照会、WebSocket 接続、投稿に回数制限をかける。Workers の Rate Limiting は拠点ごとの概算なので、存在しないIDへの連続アクセスは別に数えて遮断する
  - 発行時は暗号用の乱数を使い、重複したら作り直す (DBの一意制約で保証)
  - 内部では別に UUID を持ち、6文字のIDは作り直せるようにする

## 構成

```
apps/desktop     Tauri 2 + React + Vite
apps/web         Hono + React + Vite (1つの Worker)
packages/shared  メッセージ型、入力検証、スタンプ、ルームID
docs/            計画、調査、モック
```

- ルームごとに Durable Object を1つ置き、WebSocket の配信、NG判定、連投制限、7日分の履歴を受け持つ。期限切れの削除は alarm で行う
- 放置されたルームは毎時17分の Cron で止める。投稿時刻の記録は1時間に1回なので、実際に止まるのは7日と最大2時間後
- D1 にはユーザー、ルーム、ルーム設定、共通NGワード、操作ログを置く
- ルーム設定は1行にまとめる。Prisma の `$transaction([...])` は D1 で巻き戻らないため、複数行の更新が必要なときは D1 の `batch()` を使う

## コメントの形式

コメントは文字列のまま扱い、動くスタンプは `:cracker:` のような短い名前で埋め込む。

- 知らない名前はそのまま文字として流す。スタンプを増やしても古い Desktop が壊れない
- 文字数はスタンプ1個を1文字と数える
- NGワードは全角 / 半角、大文字 / 小文字をそろえてから判定する
- 最初のスタンプ: クラッカー、火球、ハート、笑い、草、888、炎、星、質問。ドット絵を自作し、素材のライセンスに依存しない
- クラッカーは画面の両わきから紙吹雪も出す。紙吹雪はドット絵にせず、紙片とリボンをなめらかに描く (Canvas)。ルーム側と Desktop 側の両方で止められる

## システム管理者画面

- `/admin` と `/api/admin` を Cloudflare Access の対象にする
- Worker 側でも `Cf-Access-Jwt-Assertion` の JWT を毎回検証する
- `workers.dev` とプレビューURLは無効にし、Access を通らない入口を残さない
- 機能: ルームの検索と停止、ユーザーの利用停止と削除、問い合わせ、共通NGワード、操作ログ

## Desktop の操作パネル

流しているあいだの操作パネルは最小化できる。隠しているときは、メニューバー (Windows はタスクトレイ) のアイコンから再表示、一時停止、終了ができる。

## 本番環境

- URL: https://bolide3.mogami.dev
- ドメイン、連絡先、規約のURLは `apps/web/site.config.ts`、そのほかの設定は `apps/web/cloudflare.config.ts`。`apps/web/test/wrangler.jsonc` は自動テスト専用
- 以下は `apps/web` で実行する

| 作業 | コマンド |
|---|---|
| 手元で動かす | `.dev.vars.example` を `.dev.vars` に写し、`npm run generate`、`npm run db:local`、`npm run dev` (http://localhost:5193) |
| DB の変更を本番に当てる | `npm run db:remote` |
| デプロイ | `npm run deploy` |
| ログを見る | `npx cf observability tail --worker bolide3` |

DB を変えるときは、先に `db:remote`、次に `deploy`。`BETTER_AUTH_SECRET` は Cloudflare にだけ保存してあり、デプロイしても残る。

### Google ログイン

- Google Cloud のプロジェクトは `bolide3`。OAuth クライアント `bolide3 web` のリダイレクトURIは `https://bolide3.mogami.dev/api/auth/callback/google`
- シークレットは Cloudflare にだけ保存してある。作り直すときは、2つの値を書いた JSON を用意し、`npx vite build && npx cf deploy --prebuilt --secrets-file <ファイル>` を実行してファイルを消す
- 手元の開発環境では Google のボタンは出ない

### 問い合わせ

`contact@bolide3.mogami.dev` に届いたメールを Worker が受け取り、システム管理者画面の「問い合わせ」に出す。HTML は文字に直し、添付ファイルは名前だけ残す。10MB を超えるメールは受け取らない。

### アクセス解析

Google アナリティクス 4 を使う。測定IDは `apps/web/site.config.ts`、処理は `src/analytics.ts`。

- 送るのは画面の種類だけ。ルームID、ルーム名、コメント、メールアドレスは送らない。管理画面とパスワードの再設定では動かさない
- gtag.js は読み込んだ直後に、開いている画面のURLとタイトルを自分で送り、あとからの `config` を無視する。先に `set` で値を決める今の順番を変えない
- 変えたときは、`www.google-analytics.com/g/collect` への送信の中身を必ず見る
- Analytics 側の設定: 拡張計測機能とGoogle シグナルはオフ、データの保持は2か月。変えるときはプライバシーポリシーも直す

### 保存期間

プライバシーポリシー (`apps/web/src/pages/Legal.tsx`) に書いた期間と、実際の削除 (`worker/retention.ts`、`worker/room-object.ts`) を必ず合わせる。

## 進み具合

- [x] デザイン決定
- [x] Web: ログイン、ルーム管理、投稿、配信、管理者画面
- [x] Desktop: 透過表示、再接続、表示設定、案内、ヘルプ、最小化 (Mac で確認)
- [x] 本番へのデプロイ
- [x] メールの送信と、問い合わせの受信
- [x] トップページ、利用規約、プライバシーポリシー
- [x] MIT ライセンスと、ほかの人が自分で運営するための設定の分離 (手順は `README.md`)
- [ ] Google ログインを最後まで通す (Google の画面が開くところまで確認済み)
- [ ] Windows の実機確認
- [x] CI (Linux のみ)
- [ ] リリース (手元の Mac でビルドする。残りは [auto-update.md](auto-update.md))
- [x] デスクトップ版の自動更新の実装 ([auto-update.md](auto-update.md)。Mac で確認。公開はまだ)

## 未決定

- [ ] Windows の実機確認をどう行うか
