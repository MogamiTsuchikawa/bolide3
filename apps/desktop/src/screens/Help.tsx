import { Win } from "@bolide3/ui";
import { useState, type ReactNode } from "react";
import { closeWindow, openWeb } from "../bridge.ts";
import { UpdateHelp, type UpdateCheck } from "./Update.tsx";

export const Help = ({ update, onUpdate, onBack, onWizard }: { update: UpdateCheck; onUpdate: () => void; onBack: () => void; onWizard: () => void }) => {
  const [index, setIndex] = useState(0);
  const topics: [string, ReactNode][] = [
    ["はじめかた", <><ol><li>Webでルームを作り、6文字のIDを確かめる</li><li>メイン画面の「ルーム」にIDを入れる</li><li>「発表の画面でためす」で見えかたを確かめる</li><li>「スタート」を押す</li></ol><div className="row"><button type="button" className="btn" onClick={onWizard}>はじめての案内をもう一度見る</button><button type="button" className="btn" onClick={() => openWeb("/rooms")}>Webでルームを作る</button></div></>],
    ["参加者の集めかた", <p>参加用のIDとQRコードを画面のすみに出せます。参加者はスマートフォンで読み取るだけで、ログインはいりません。</p>],
    ["Zoomで共有する", <p>共有するものを選ぶ画面で「画面全体」を選んでください。ウィンドウだけを選ぶと、コメントは相手に見えません。</p>],
    ["コメントが流れない", <ol><li>緑のランプがついているか見る</li><li>Webのルーム一覧で、受付中になっているか確かめる</li><li>「画面」タブで、流すディスプレイを確かめる</li><li>操作パネルの「一時停止」が押されたままになっていないか見る</li></ol>],
    ["IDが見つからない", <><p>IDは大文字と小文字を区別します。入れまちがいがないか確かめてください。</p><p>コメントのないまま7日たったルームは、受付が止まってIDが使えなくなります。Webで受付を始めると、新しいIDが出ます。</p></>],
    ["操作パネルが邪魔なとき", <p>操作パネルの最小化ボタンを押すと、画面から消えます。メニューバー（Windowsではタスクトレイ）の火球のアイコンから、もう一度出したり、一時停止や終了をしたりできます。</p>],
    ["接続が切れたら", <p>自動でつなぎ直します。黄色いランプのあいだは、そのまま待ってください。</p>],
    ["絵文字とスタンプ", <p>スタンプはコメントの中に混ぜて使えます。クラッカーが送られると、画面の両わきから紙吹雪が飛びます。止めたいときは「絵文字」タブで切れます。</p>],
    ["版と更新", <UpdateHelp update={update} onUpdate={onUpdate} />],
  ];
  return (
    <Win drag className="fill" title="bolide3 ヘルプ" onClose={closeWindow}>
      <div className="body stack fill">
        <div className="row"><button type="button" className="btn" onClick={onBack}>メイン画面に戻る</button></div>
        <div className="help grow" style={{ minHeight: 0 }}>
          <ul className="in toc">{topics.map(([title], i) => <li key={title}><button type="button" aria-current={i === index} onClick={() => setIndex(i)}>{title}</button></li>)}</ul>
          <article className="in article"><h3>{topics[index]![0]}</h3>{topics[index]![1]}</article>
        </div>
      </div>
    </Win>
  );
};
