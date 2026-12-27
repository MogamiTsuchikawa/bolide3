import { cleanComment, commentLength, isEmojiOnly } from "@bolide3/shared";
import { Check, DEFAULT_FLOW, FlowScreen, Monitor, Stamp, StampPalette, useDemo, Win, type FlowHandle } from "@bolide3/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { Footer } from "./Footer.tsx";
import { JoinForm } from "./Join.tsx";

const MAX = 50;
const SMALL = { ...DEFAULT_FLOW, size: 24, lanes: 6, sec: 7 };
const WIDE = { ...DEFAULT_FLOW, size: 40, lanes: 9 };
const SLIDES = [
  { title: "第1回 はじめに", lines: ["今日の話を聞きながら、", "思ったことを送ってください。"] },
  { title: "質問はありますか？", lines: ["手を挙げなくても、", "スマホから聞けます。"] },
  { title: "ありがとうございました", lines: ["最後はクラッカーで", "しめましょう。"] },
];

const Demo = () => {
  const monitor = useRef<FlowHandle>(null), page = useRef<FlowHandle>(null);
  const wideNow = useRef(false);
  const flow = useRef<FlowHandle>({ push: (item) => (wideNow.current ? page : monitor).current?.push(item) });
  const [wide, setWide] = useState(false);
  const [slide, setSlide] = useState(0);
  const [text, setText] = useState("");
  useDemo(flow);

  const choose = (on: boolean) => { wideNow.current = on; setWide(on); };
  const comment = cleanComment(text);
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!comment) return;
    flow.current.push({ text: comment, big: isEmojiOnly(comment) });
    setText("");
  };
  const { title, lines } = SLIDES[slide]!;
  return (
    <>
      <Win icon title="ためしに流してみる" status={<><span>この画面だけの見本です</span><span>{slide + 1} / {SLIDES.length} 枚目</span></>}>
        <div className="body stack">
          <Monitor><FlowScreen ref={monitor} options={SMALL}><div className="slide"><b>{title}</b>{lines.map((l) => <div key={l}>{l}</div>)}</div></FlowScreen></Monitor>
          <form className="row nowrap" onSubmit={send}>
            <input className="in" aria-label="ためしに流すコメント" placeholder="コメントを入れて流す" value={text} onChange={(e) => { if (commentLength(e.target.value) <= MAX) setText(e.target.value); }} />
            <button type="submit" className="btn main fix" disabled={!comment}>流す</button>
          </form>
          <StampPalette emoji={["👏", "😂", "🎉", "👍"]} onPick={(piece) => flow.current.push({ text: piece, big: true })} />
          <div className="row"><Check checked={wide} onChange={choose}>このページ全体に流す</Check><button type="button" className="btn" style={{ marginLeft: "auto" }} onClick={() => setSlide((slide + 1) % SLIDES.length)}>次のスライド</button></div>
        </div>
      </Win>
      <div className="page-flow" aria-hidden="true"><FlowScreen ref={page} options={WIDE} /></div>
    </>
  );
};

export default function Home() {
  const [, go] = useLocation();
  useEffect(() => { document.title = "bolide3 - 発表の画面にコメントを流す"; }, []);
  return (
    <>
      <main className="lp">
        <div className="col">
          <Win icon title="bolide3"><div className="body stack">
            <h1 className="hero"><Stamp name="meteor" size={64} /><span>発表の画面に、<br />みんなのコメントを流そう</span></h1>
            <p>bolide3 は、授業や発表会、イベントの画面にコメントを流すサービスです。参加する人は、アプリもログインもいりません。</p>
          </div></Win>
          <Win title="参加する"><div className="body stack"><p>会場の画面に出ている6文字のIDを入れてください。</p><JoinForm /></div></Win>
          <Win title="ルームを作る"><div className="body stack"><p>発表する人は、ログインしてルームを作ります。無料で使えます。</p><button type="button" className="btn big" onClick={() => go("/rooms")}>ルームを作る</button></div></Win>
          <Win title="発表する人ができること"><ul className="body points">
            <li>流したくない言葉をNGワードに登録する</li>
            <li>文字数や、続けて送れる間隔を決める</li>
            <li>コメントを7日間見返し、CSVで保存する</li>
            <li>受付をいつでも止め、IDを作り直す</li>
          </ul></Win>
        </div>
        <div className="col">
          <Demo />
          <Win title="使いかた"><ol className="body steps">
            <li><b>ルームを作る</b>参加用の6文字のIDとQRコードができます。</li>
            <li><b>発表するパソコンでつなぐ</b>デスクトップアプリにIDを入れると、スライドの上にコメントが重なります。スライドの操作はそのままできます。</li>
            <li><b>みんながスマホから送る</b>文字のほかに、絵文字や動くスタンプも流せます。</li>
          </ol><div className="body"><p className="notice">デスクトップアプリ (Mac / Windows) は公開の準備中です。</p></div></Win>
        </div>
      </main>
      <Footer />
    </>
  );
}
