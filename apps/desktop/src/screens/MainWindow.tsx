import {
  Alert, Check, CodeInput, DEFAULT_COLORS, FlowScreen, Lamp, Monitor, RoomIdText, StampPalette, Tabs, useDemo, Win, type FlowHandle,
} from "@bolide3/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { closeWindow, listDisplays, minimize, openWeb, type Display } from "../bridge.ts";
import { flowOptions, type Settings } from "../settings.ts";
import type { RoomInput } from "./App.tsx";
import { JoinCard } from "./JoinCard.tsx";
import { describe } from "./status.ts";
import { Tour } from "./Tour.tsx";

const COLORS = [...DEFAULT_COLORS, "#ff0000", "#0000ff", "#008000", "#ff8000", "#c0c0c0"];
const AREAS = [[1, "画面全体"], [0.5, "上半分"], [0.25, "上のほうだけ"]] as const;
const PREVIEW_HEIGHT = 154;
/** IDを入れる前のプレビューに出す見本 */
const SAMPLE_ID = "ACDEFG";
type TabKey = "room" | "motion" | "color" | "emoji" | "display";

export const RoomStatus = ({ room }: { room: RoomInput }) => {
  const { lamp, text } = describe(room.state);
  return (
    <p role="status" style={{ marginTop: 10 }}>
      {room.rejected ? `「${room.rejected}」はIDに使われない文字です。似た文字を確かめてください。` : room.state.status === "idle" ? text : <><Lamp state={lamp} />{text}</>}
    </p>
  );
};

type Props = {
  room: RoomInput; settings: Settings; patch: (changes: Partial<Settings>) => void; error: string | null; onError: (error: string | null) => void;
  newVersion: string | undefined; onUpdate: () => void;
  onStart: (test: boolean) => void; onHelp: () => void; tour: boolean; onTour: (show: boolean) => void;
};

export const MainWindow = ({ newVersion, onUpdate, room, settings: s, patch, error, onError, onStart, onHelp, tour, onTour }: Props) => {
  const [tab, setTab] = useState<TabKey>("room");
  const flow = useRef<FlowHandle>(null);
  const options = useMemo(() => ({ ...flowOptions(s, PREVIEW_HEIGHT), sec: s.sec * 0.5 }), [s]);
  const displays = useDisplays();
  const display = currentDisplay(displays, s.display);
  useDemo(flow);
  const preview = (text: string) => flow.current?.push({ text });
  const status = describe(room.state);

  return (
    <Win icon drag className="fill" title="bolide3" onMinimize={minimize} onClose={closeWindow}
      status={<><span><Lamp state={status.lamp} />{room.state.status === "online" ? "接続中" : room.state.status === "idle" ? "未接続" : status.text}</span>{newVersion ? <button type="button" onClick={onUpdate}>新しい版 {newVersion} があります</button> : <span>設定は自動で保存されます</span>}</>}>
      <div className="body app">
        <div className="stack">
          <Monitor id="tour-preview"><FlowScreen ref={flow} options={options}>{s.showQr && <JoinCard roomId={s.roomId || SAMPLE_ID} scale={PREVIEW_HEIGHT / (display ? display.height / display.scale : 1080)} />}</FlowScreen></Monitor>
          <button type="button" className="btn big" onClick={() => onStart(true)}>発表の画面でためす</button>
          <button type="button" className="btn main big" id="tour-start" disabled={room.state.status !== "online"} onClick={() => onStart(false)}>スタート</button>
          <div className="row"><button type="button" className="btn" onClick={() => onTour(true)}>使いかた</button><button type="button" className="btn" onClick={onHelp}>ヘルプ</button></div>
        </div>
        <Tabs id="tour-tabs" active={tab} onSelect={setTab} items={[
          { key: "room", label: "ルーム", content: (
            <div className="stack">
              <div id="tour-code"><div style={{ marginBottom: 6 }}>ルームID</div><CodeInput value={room.value} onChange={room.set} /><RoomStatus room={room} /></div>
              {s.recent.length > 0 && <fieldset><legend>最近のルーム</legend><div className="recent">{s.recent.map((r) => <button key={r.id} type="button" className="btn" title={r.name} onClick={() => room.set(r.id)}><span className="name">{r.name || "名前なし"}</span><RoomIdText id={r.id} /></button>)}</div></fieldset>}
              <Check checked={s.showQr} onChange={(showQr) => patch({ showQr })}>参加用のIDとQRコードを画面のすみに出す</Check>
              <button type="button" className="btn" onClick={() => openWeb("/rooms")}>Webでルームを作る</button>
            </div>) },
          { key: "motion", label: "動き", content: (
            <div className="stack">
              <label className="f"><span>速さ</span><input type="range" min={3} max={20} value={23 - s.sec} onChange={(e) => patch({ sec: 23 - Number(e.target.value) })} /><span className="ends"><span>おそい</span><span>{s.sec} 秒で横切る</span><span>はやい</span></span></label>
              <label className="f"><span>行の数</span><input type="range" min={2} max={15} value={s.lanes} onChange={(e) => patch({ lanes: Number(e.target.value) })} /><span className="ends"><span>2</span><span>{s.lanes} 行</span><span>15</span></span></label>
              <fieldset><legend>流す場所</legend><div className="stack">{AREAS.map(([area, label]) => <Check key={area} type="radio" name="area" checked={s.area === area} onChange={() => patch({ area })}>{label}</Check>)}</div></fieldset>
            </div>) },
          { key: "color", label: "文字と色", content: (
            <div className="stack">
              <label className="f"><span>文字の大きさ</span><input type="range" min={2} max={14} step={0.5} value={s.fontPercent} onChange={(e) => patch({ fontPercent: Number(e.target.value) })} /><span className="ends"><span>小さい</span><span>大きい</span></span></label>
              <div><p>使う色 (選んだ色からランダムに決まります)</p><div className="swatch">{COLORS.map((c) => {
                const on = s.colors.includes(c);
                return <button key={c} type="button" style={{ background: c }} aria-label={`色 ${c}`} aria-pressed={on} disabled={on && s.colors.length === 1} onClick={() => patch({ colors: on ? s.colors.filter((x) => x !== c) : [...s.colors, c] })} />;
              })}</div></div>
              <Check checked={s.edge} onChange={(edge) => patch({ edge })}>文字を黒くふちどる</Check>
            </div>) },
          { key: "emoji", label: "絵文字", content: (
            <div className="stack">
              <Check checked={s.animateStamps} onChange={(animateStamps) => patch({ animateStamps })}>スタンプを動かす</Check>
              <Check checked={s.confetti} onChange={(confetti) => patch({ confetti })}>クラッカーで紙吹雪を出す</Check>
              <p>押すと左の画面に流れます。</p><StampPalette onPick={preview} emoji={["👏", "😂", "🎉", "👍", "🔥"]} />
            </div>) },
          { key: "display", label: "画面", content: <Displays displays={displays} current={display} onSelect={(display) => patch({ display })} /> },
        ]} />
      </div>
      {tour && <Tour onTab={() => setTab("room")} onClose={() => onTour(false)} />}
      {error && <Alert title="開始できません" onClose={() => onError(null)}>{error}</Alert>}
    </Win>
  );
};

const currentDisplay = (displays: Display[], selected: number | null): Display | undefined =>
  displays.find((d) => d.index === selected) ?? displays.find((d) => d.primary) ?? displays[0];

const useDisplays = () => {
  const [displays, setDisplays] = useState<Display[]>([]);
  useEffect(() => {
    const load = () => void listDisplays().then(setDisplays).catch(() => setDisplays([]));
    load();
    addEventListener("focus", load);
    return () => removeEventListener("focus", load);
  }, []);
  return displays;
};

const Displays = ({ displays, current, onSelect }: { displays: Display[]; current: Display | undefined; onSelect: (index: number) => void }) => {
  if (!current) return <p>ディスプレイを調べています。</p>;
  const left = Math.min(...displays.map((d) => d.x)), top = Math.min(...displays.map((d) => d.y));
  const width = Math.max(...displays.map((d) => d.x + d.width)) - left, height = Math.max(...displays.map((d) => d.y + d.height)) - top;
  const scale = Math.min(360 / width, 124 / height);
  return (
    <div className="stack">
      <p>コメントを流すディスプレイ</p>
      <div className="displays">{displays.map((d) => (
        <button key={d.index} type="button" aria-label={`ディスプレイ ${d.index + 1}`} aria-pressed={d.index === current.index} onClick={() => onSelect(d.index)}
          style={{ left: (d.x - left) * scale + 2, top: (d.y - top) * scale + 2, width: d.width * scale - 4, height: d.height * scale - 4 }}>{d.index + 1}</button>
      ))}</div>
      <p>ディスプレイ {current.index + 1}{current.primary ? " (メイン)" : ""} {current.width} × {current.height}</p>
      <p>発表資料を映すほうを選んでください。「発表の画面でためす」で確かめられます。</p>
    </div>
  );
};
