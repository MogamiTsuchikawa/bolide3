# 調査結果

2026-12-27 時点。「実測」はローカルの Workers 環境 (`wrangler dev`) での結果で、Cloudflare 本番では未確認。

## bolide2 の仕様

- 設定、透明オーバーレイ、停止ボタンの3ウィンドウ
- コメントは10秒固定で右から左へ流れる。空いている行を優先し、色は指定した中からランダム
- 接続先は bolide2 サーバー (16文字のID)、デジクリ、カスタムURL
- 受信形式は `{"type":"comment.created","body":{"text":"..."}}` と旧形式の `{"comment":"..."}`
- `bolide2-server` は認証サンプルのみで、ルーム、投稿、WebSocket は未実装

bolide3 で直す点: 切断しても再接続しない / 表示設定が保存されない / 速度の設定がない / テスト表示を始めるボタンがない / メインディスプレイにしか出せない

## Prisma と D1

| 項目 | 結果 |
|---|---|
| Prisma 8.0.1 (最新) | D1 用パッケージなし。SQLite 対応は早期アクセス ([リリースノート](https://github.com/prisma/orm/releases/tag/v8.0.1)) |
| Prisma 7.10.1 | 実測で読み書きに成功。8.0.1 のリリースから18か月は修正が提供される |
| 対話型トランザクション | 実測でエラー |
| `$transaction([...])` | 実測で、途中で失敗しても巻き戻らない |
| D1 の `batch()` | 実測で巻き戻る |
| Better Auth 1.7 + Prisma 7 | 実測でメール / パスワードの登録とログインに成功。Google は未確認 |

`npx prisma` は 8 系を取得するため、7 系をバージョン固定で入れる。マイグレーションは `prisma migrate diff` で SQL を作り、`cf d1 migrations apply` で適用する。

## Cloudflare

- CPU時間の上限は無料プランで1リクエスト10ms ([上限](https://developers.cloudflare.com/workers/platform/limits/))。パスワードのハッシュ化は実測で約30msのため、有料プランを使う
- Email Sending はベータ。有料プランなら任意の宛先に送れる。月3,000通まで込み、超過は1,000通ごとに$0.35 ([料金](https://developers.cloudflare.com/email-service/platform/pricing/))。新規アカウントの1日の上限は非公開
- `mogami.dev` は Cloudflare DNS を使用中。`bolide3.mogami.dev` を送信用に有効化済み (2026-12-27)。Gmail への到達も確認済み
- Rate Limiting は拠点ごとの概算で、期間は10秒か60秒のみ ([ドキュメント](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/))
- Durable Object の alarm は1つにつき1件。少なくとも1回は実行される ([ドキュメント](https://developers.cloudflare.com/durable-objects/api/alarms/))
- Access を前に置いても、Worker 側で JWT の検証が必要 ([ドキュメント](https://developers.cloudflare.com/workers/configuration/cloudflare-access/))

## Tauri で先に確かめること

- Mac で全画面アプリの上に出ないという報告が未解決 ([#9557](https://github.com/tauri-apps/tauri/issues/9557))。ネイティブコードか `tauri-nspanel` が必要になる可能性がある
- Mac でビルド後に透過しないという報告が未解決 ([#13415](https://github.com/tauri-apps/tauri/issues/13415))
- Windows でクリック透過が効かないという報告が、対応なしで終了 ([#11461](https://github.com/tauri-apps/tauri/issues/11461))
- ルームを消すとき、Durable Object の `ctx.abort()` をすぐ呼ぶと、本番では送りかけの WebSocket メッセージが捨てられ 1006 で切れる。手元では再現しない。1秒おいてから止める
