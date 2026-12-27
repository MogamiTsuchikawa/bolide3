import type { Downloads } from "../downloads.ts";

/** undefined は読み込み中、null は公開した版がまだない */
export type DownloadState = Downloads | null | "failed" | undefined;

export const Download = ({ state }: { state: DownloadState }) => {
  if (state === undefined) return null;
  if (state === null) return <p className="notice">デスクトップアプリ (Mac / Windows) は公開の準備中です。</p>;
  if (state === "failed") return <p className="notice">デスクトップアプリのダウンロード先を読み込めませんでした。しばらく待ってから、ページを開き直してください。</p>;
  return (
    <div className="download" id="download">
      <h3>デスクトップアプリをダウンロード</h3>
      <p>発表に使うパソコンに入れてください。コメントを送る人には必要ありません。</p>
      <div className="download-buttons">
        <div><a className="btn main big" href={state.mac}>Mac 版</a><small>macOS 12 以降</small></div>
        <div><a className="btn main big" href={state.windows}>Windows 版</a><small>Windows 10 以降 (64ビット)</small></div>
      </div>
      <p>バージョン {state.version}。最初に開くときは、パソコンが警告を出します。次の手順で開いてください。</p>
      <details>
        <summary>Mac で最初に開くとき</summary>
        <ol>
          <li>ダウンロードしたファイルを開き、bolide3 を「アプリケーション」に移します。</li>
          <li>bolide3 を開きます。警告が出たら「完了」を押します。「ゴミ箱に入れる」は押さないでください。</li>
          <li>「システム設定」の「プライバシーとセキュリティ」を開き、下のほうにある「このまま開く」を押します。このボタンは、手順2から約1時間だけ表示されます。</li>
          <li>もう一度確認が出たら、開くほうのボタンを押します。パスワードを求められたら、Mac にログインするときのものを入れます。</li>
        </ol>
        <p>Apple の審査 (公証) を受けていないため、この警告が出ます。2回目からはそのまま開けます。</p>
      </details>
      <details>
        <summary>Windows で最初に開くとき</summary>
        <ol>
          <li>ダウンロードしたファイルを開きます。</li>
          <li>「PC を保護しました」という画面が出たら、「詳細情報」を押します。</li>
          <li>「実行」を押すと、インストールが始まります。</li>
        </ol>
        <p>ファイルに発行元の署名がないため、この警告が出ます。</p>
      </details>
    </div>
  );
};
