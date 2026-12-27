import { Check, CodeInput, FlowScreen, Monitor, Stamp, Win, type FlowHandle } from "@bolide3/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { openWeb } from "../bridge.ts";
import { flowOptions, type Settings } from "../settings.ts";
import type { RoomInput } from "./App.tsx";
import { RoomStatus } from "./MainWindow.tsx";

/** 夜空を飛ぶ火球のドット絵 */
const Sky = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const dot = (x: number, y: number, color: string, h = 1) => { ctx.fillStyle = color; ctx.fillRect(x, y, 1, h); };
    ctx.fillStyle = "#000040";
    ctx.fillRect(0, 0, 48, 104);
    for (let i = 0; i < 50; i++) dot((i * 37) % 48, (i * 53) % 104, ["#fff", "#8080ff", "#c0c0c0"][i % 3]!);
    for (let x = 0; x < 48; x++) dot(x, 95 - Math.round(Math.sin(x / 7) * 3 + Math.sin(x / 3)), "#008080", 20);
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const px = x - 11, py = y - 28, along = (px - py) / Math.SQRT2, off = Math.abs(px + py) / Math.SQRT2, r = Math.hypot(px, py);
      const t = along / 38, w = 9 * (1 - t);
      const color = r < 4 ? "#fff" : r < 6.5 ? "#ffe000" : r < 9 ? "#ff8000"
        : along > 0 && t < 1 && off < w ? (off < w * 0.3 && t < 0.6 ? "#ffe000" : off < w * 0.65 ? "#ff8000" : "#e01010") : null;
      if (color) dot(x + 4, y + 26, color);
    }
  }, []);
  return <div className="art"><canvas ref={ref} width={48} height={104} aria-hidden="true" /></div>;
};

type Props = { room: RoomInput; settings: Settings; onTest: () => void; onClose: () => void; onFinish: (tour: boolean) => void };
export const Wizard = ({ room, settings, onTest, onClose, onFinish }: Props) => {
  const [step, setStep] = useState(0);
  const [tour, setTour] = useState(true);
  const [tried, setTried] = useState(false);
  const flow = useRef<FlowHandle>(null);
  const options = useMemo(() => ({ ...flowOptions(settings, 175), sec: 4 }), [settings]);
  const connected = room.state.status === "online";
  const tryFlow = () => {
    setTried(true);
    ["こんにちは", ":cracker:", "見えていますか :star:"].forEach((text, i) => setTimeout(() => flow.current?.push({ text }), i * 600));
  };

  const steps = [
    <><h3>コメントを画面に流そう</h3><p>bolide3 は、参加者が送ったコメントを、発表中の画面の上に流すアプリです。</p><p>これから3つの準備をします。1分ほどで終わります。</p><ol><li>ルームにつなぐ</li><li>ためしに流す</li><li>画面共有のしかたを知る</li></ol></>,
    <><h3>ルームにつなぐ</h3><p>Webのルーム一覧に出ている6文字のIDを入れてください。</p><CodeInput value={room.value} onChange={room.set} autoFocus /><RoomStatus room={room} /><p>まだルームがないときは、Webで作れます。</p><button type="button" className="btn" onClick={() => openWeb("/rooms")}>Webでルームを作る</button></>,
    <><h3>ためしに流す</h3><Monitor><FlowScreen ref={flow} options={options} /></Monitor><div className="row" style={{ justifyContent: "center", margin: "12px 0" }}><button type="button" className="btn" onClick={tryFlow}>この中で流す</button><button type="button" className="btn" onClick={() => { setTried(true); onTest(); }}>発表の画面で流す</button></div><p role="status">{tried ? "流れているのが見えたら、次へ進んでください。" : "ボタンを押すと、見本のコメントが流れます。"}</p></>,
    <><h3>「画面全体」を共有する</h3><p>ZoomやMeetでは、ウィンドウではなく画面全体を選んでください。ウィンドウだけを共有すると、コメントは相手に見えません。</p><div className="share">
      <div><svg viewBox="0 0 80 52" aria-hidden="true"><path d="M1 1h78v50H1z" fill="#008080" stroke="#00a000" strokeWidth="2" /><path d="M12 12h56v32H12z" fill="#fff" stroke="#000" /><path d="M18 18h26v4H18zM40 28h34v4H40zM8 36h24v4H8z" fill="#e01010" /></svg>○ 画面全体</div>
      <div><svg viewBox="0 0 80 52" aria-hidden="true"><path d="M1 1h78v50H1z" fill="#808080" stroke="#808080" strokeWidth="2" /><path d="M12 12h56v32H12z" fill="#fff" stroke="#a00000" strokeWidth="2" /><path d="M18 20h30v3H18zM18 28h40v3H18z" fill="#c0c0c0" /></svg>× ウィンドウだけ</div></div></>,
    <><h3>準備ができました</h3><div className="msg" style={{ marginBottom: 12 }}><Stamp name="cracker" /><p>「完了」を押すとメイン画面が開きます。</p></div><Check checked={tour} onChange={setTour}>メイン画面の使いかたを見る</Check><p style={{ marginTop: 12 }}>この案内は、あとからヘルプでもう一度見られます。</p></>,
  ];
  const last = step === steps.length - 1;
  return (
    <Win icon drag className="fill" title="bolide3 をはじめる" onClose={onClose}>
      <div className="wizard"><Sky /><div className="step" key={step}>{steps[step]}</div></div>
      <div className="wizard-foot row">
        <button type="button" className="btn" onClick={() => onFinish(false)}>スキップ</button>
        <span className="grow" style={{ textAlign: "center" }}>{step + 1} / {steps.length}</span>
        <button type="button" className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}>戻る</button>
        <button type="button" className="btn main" disabled={step === 1 && !connected} onClick={() => (last ? onFinish(tour) : setStep(step + 1))}>{last ? "完了" : "次へ"}</button>
      </div>
    </Win>
  );
};
