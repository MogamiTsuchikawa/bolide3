import { cleanComment, commentLength, type PublicRoom } from "@bolide3/shared";
import { Alert, Check, CommentText, EMOJI, Lamp, RoomIdText, StampPalette, Tabs, Win } from "@bolide3/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { api, ApiFailure, errorText } from "../api.ts";
import { LegalLinks } from "./Footer.tsx";

/** 連続投稿の間隔を人ごとに数えるための番号。名前やログインとは結びつかない */
const clientId = (() => {
  const make = () => crypto.randomUUID();
  try {
    const saved = localStorage.getItem("bolide3-client");
    if (saved && /^[0-9a-f-]{36}$/.test(saved)) return saved;
    const id = make();
    localStorage.setItem("bolide3-client", id);
    return id;
  } catch {
    return make();
  }
})();

type Sent = { key: number; text: string; at: Date };

export const Post = ({ code }: { code: string }) => {
  const [, go] = useLocation();
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [text, setText] = useState("");
  const [big, setBig] = useState(true);
  const [tab, setTab] = useState<"stamp" | "emoji">("stamp");
  const [sent, setSent] = useState<Sent[]>([]);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [readyAt, setReadyAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const load = () => api.room(code).then((r) => { setRoom(r); setFailure(null); }, (e: unknown) => {
      // 一時的な通信の失敗では、書きかけの画面を消さない
      if (!(e instanceof ApiFailure) || e.code !== "network") setFailure(e);
    });
    void api.room(code).then(setRoom, setFailure);
    const visible = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [code]);
  useEffect(() => { if (room) document.title = `${room.name} - bolide3`; }, [room]);
  useEffect(() => {
    if (readyAt <= Date.now()) return;
    const timer = setInterval(() => { setNow(Date.now()); if (Date.now() >= readyAt) clearInterval(timer); }, 200);
    return () => clearInterval(timer);
  }, [readyAt]);

  if (failure) {
    const gone = failure instanceof ApiFailure && failure.code === "not_found";
    return <Alert title="参加できません" onClose={() => go("/")}>{gone ? "このIDのルームは見つかりません。IDが新しくなっていないか、会場の画面を確かめてください。" : errorText(failure)}</Alert>;
  }
  if (!room) return <Win icon title="bolide3" className="post"><div className="body" role="status">ルームを開いています。</div></Win>;

  const length = commentLength(cleanComment(text));
  const wait = Math.max(0, Math.ceil((readyAt - now) / 1000));
  const ready = room.open && !busy && wait === 0 && length > 0 && length <= room.maxLength;

  const insert = (piece: string) => {
    const el = input.current!;
    const start = el.selectionStart, end = el.selectionEnd;
    setText(text.slice(0, start) + piece + text.slice(end));
    requestAnimationFrame(() => el.setSelectionRange(start + piece.length, start + piece.length));
  };
  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      const result = await api.post(code, { text, big, clientId });
      setSent((list) => [{ key: Date.now(), text: result.text, at: new Date() }, ...list].slice(0, 50));
      setText("");
      setNow(Date.now());
      setReadyAt(Date.now() + room.intervalSec * 1000);
    } catch (e) {
      if (e instanceof ApiFailure && (e.code === "too_fast" || e.code === "too_many") && e.detail.retryAfterMs) {
        setNow(Date.now());
        setReadyAt(Date.now() + e.detail.retryAfterMs);
      }
      if (e instanceof ApiFailure && e.code === "room_closed") setRoom({ ...room, open: false });
      else if (e instanceof ApiFailure && e.code === "not_found") setFailure(e);
      else setAlert(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const palettes = [
    ...(room.allowStamps ? [{ key: "stamp" as const, label: "動くスタンプ", content: <StampPalette onPick={insert} /> }] : []),
    ...(room.allowEmoji ? [{ key: "emoji" as const, label: "絵文字", content: <div className="pal">{EMOJI.map((e) => <button key={e} type="button" className="btn" onClick={() => insert(e)}>{e}</button>)}</div> }] : []),
  ];
  return (
    <Win icon title={room.name} className="post" onClose={() => go("/")}
      status={<><span><Lamp state={room.open ? "on" : "wait"} />{room.open ? "受付中" : "受付停止中"}</span><span>ID: <RoomIdText id={code} /></span></>}>
      <form className="body stack" onSubmit={send}>
        {!room.open && <p className="notice" role="status">いまは受付を止めています。再開したら、この画面を開き直してください。</p>}
        <label className="f"><span>コメント</span>
          <textarea ref={input} className="in" rows={2} enterKeyHint="send" placeholder="ここに入力" value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
        </label>
        <div className="row"><Check checked={big} onChange={setBig}>絵文字だけなら大きく流す</Check><span className={length > room.maxLength ? "over" : ""} style={{ marginLeft: "auto" }}>{length} / {room.maxLength}</span></div>
        {palettes.length > 0 && <Tabs active={palettes.some((p) => p.key === tab) ? tab : palettes[0]!.key} onSelect={setTab} items={palettes} />}
        <button type="submit" className="btn main big" disabled={!ready}>{busy ? "送っています" : wait > 0 ? `あと ${wait} 秒で送れます` : "流す"}</button>
        <div><div>送ったコメント</div><ul className="in log" aria-live="polite">{sent.map((s) => <li key={s.key}><CommentText text={s.text} /><time>{s.at.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}</time></li>)}</ul></div>
        <LegalLinks />
      </form>
      {alert && <Alert title="送信できません" onClose={() => { setAlert(null); input.current?.focus(); }}>{alert}</Alert>}
    </Win>
  );
};
