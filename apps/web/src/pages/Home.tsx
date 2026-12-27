import { cleanComment, commentLength, isEmojiOnly } from "@bolide3/shared";
import { Check, DEFAULT_FLOW, FlowScreen, Monitor, Stamp, StampPalette, useDemo, type FlowHandle } from "@bolide3/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { site } from "../../site.config.ts";
import { loadDownloads } from "../downloads.ts";
import { Download, type DownloadState } from "./Download.tsx";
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
      <div className="demo stack">
        <Monitor><FlowScreen ref={monitor} options={SMALL}><div className="slide"><b>{title}</b>{lines.map((l) => <div key={l}>{l}</div>)}</div></FlowScreen></Monitor>
        <div className="panel stack">
          <h2>ためしに流してみる</h2>
          <form className="row nowrap" onSubmit={send}>
            <input className="in" aria-label="ためしに流すコメント" placeholder="コメントを入力" value={text} onChange={(e) => { if (commentLength(e.target.value) <= MAX) setText(e.target.value); }} />
            <button type="submit" className="btn main fix" disabled={!comment}>流す</button>
          </form>
          <StampPalette emoji={["👏", "😂", "👍"]} onPick={(piece) => flow.current.push({ text: piece, big: true })} />
          <div className="row"><Check checked={wide} onChange={choose}>このページ全体に流す</Check><button type="button" className="btn" style={{ marginLeft: "auto" }} onClick={() => setSlide((slide + 1) % SLIDES.length)}>次のスライド</button></div>
        </div>
      </div>
      <div className="page-flow" aria-hidden="true"><FlowScreen ref={page} options={WIDE} /></div>
    </>
  );
};

const STEPS = [
  ["ルームを作る", "参加用の6文字のIDとQRコードができます。"],
  ["発表するパソコンでつなぐ", "デスクトップアプリにIDを入れると、スライドの上にコメントが重なります。スライドの操作はそのままできます。"],
  ["みんながスマホから送る", "文字のほかに、絵文字や動くスタンプも流せます。"],
] as const;
const FEATURES = [
  ["NGワード", "流したくない言葉を登録しておくと、送る前に止めます。"],
  ["文字数と間隔", "長さの上限と、続けて送れる間隔を決められます。"],
  ["履歴", "コメントを7日間見返し、CSVで保存できます。"],
  ["受付の停止", "受付をいつでも止め、IDを作り直せます。"],
] as const;

export default function Home() {
  const [downloads, setDownloads] = useState<DownloadState>();
  // アプリを配布しない運営者のサイトでは、何も表示しない
  useEffect(() => { if (site.desktopUpdates) loadDownloads().then(setDownloads, () => setDownloads("failed")); }, []);
  useEffect(() => { document.title = "bolide3 - 発表の画面にコメントを流す"; }, []);
  return (
    <div className="site">
      <header className="site-head"><div className="hold">
        <Link href="/" className="brand"><Stamp name="meteor" size={28} />bolide3</Link>
        <nav><a href="#how">使いかた</a>{downloads && downloads !== "failed" && <a href="#download">ダウンロード</a>}<Link href="/login" className="btn">ログイン</Link></nav>
      </div></header>
      <main>
        <section className="hero"><div className="hold">
          <div className="lead"><h1>発表の画面に、<br />みんなのコメントを<wbr />流そう</h1>
            <p>授業や発表会、イベントの画面にコメントを流すサービスです。参加する人は、アプリもログインもいりません。</p></div>
          <div className="panel stack join"><h2>ルームに参加する</h2><p>会場の画面に出ている6文字のIDを入れてください。</p><JoinForm /></div>
          <Demo />
        </div></section>
        <section className="band" id="how"><div className="hold">
          <h2>使いかた</h2>
          <ol className="cards three">{STEPS.map(([name, text], i) => <li key={name}><i aria-hidden="true">{i + 1}</i><h3>{name}</h3><p>{text}</p></li>)}</ol>
          <Download state={downloads} />
        </div></section>
        <section className="band white"><div className="hold">
          <h2>発表する人ができること</h2>
          <ul className="cards four">{FEATURES.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ul>
        </div></section>
        <section className="start"><div className="hold">
          <h2>ルームを作って始めよう</h2><p>ログインすると、すぐにルームを作れます。無料で使えます。</p>
          <Link href="/rooms" className="btn main big">ルームを作る</Link>
        </div></section>
      </main>
      <Footer />
    </div>
  );
}
