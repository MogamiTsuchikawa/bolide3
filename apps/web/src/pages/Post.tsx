import { cleanComment, commentLength, hasStamp, type PublicRoom } from "@bolide3/shared";
import { Check, CommentText, EMOJI, Lamp, RoomIdText, Stamp, StampPalette, Tabs } from "@bolide3/ui";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { api, ApiFailure, errorText } from "../api.ts";
import { LegalLinks } from "./Footer.tsx";
import { JoinForm } from "./Join.tsx";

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
const time = (at: Date) => at.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });

/** 画面の高さを、キーボードを除いた見えている範囲に合わせる。iPhone ではキーボードが出ても 100dvh が変わらない */
const useVisibleHeight = () => {
  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    const fit = () => {
      // 指で拡大しているあいだは合わせない
      if (view.scale > 1.01) return;
      root.style.setProperty("--view", `${view.height}px`);
      root.classList.toggle("low", view.height < 480);
      scrollTo(0, 0);
    };
    fit();
    view.addEventListener("resize", fit);
    return () => { view.removeEventListener("resize", fit); root.style.removeProperty("--view"); root.classList.remove("low"); };
  }, []);
};

const Screen = ({ title, info, children }: { title: string; info?: ReactNode; children: ReactNode }) => {
  useVisibleHeight();
  return (
    <div className="room">
      <header className="room-head"><Link href="/" aria-label="bolide3 のトップへ"><Stamp name="meteor" size={28} /></Link><h1>{title}</h1>{info}</header>
      {children}
    </div>
  );
};

export const Post = ({ code }: { code: string }) => {
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [text, setText] = useState("");
  const [big, setBig] = useState(true);
  const [tab, setTab] = useState<"stamp" | "emoji">("stamp");
  const [sent, setSent] = useState<Sent[]>([]);
  const [error, setError] = useState<string | null>(null);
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

  // 入力した行数に合わせて欄を広げる
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text, room]);

  if (failure) {
    const gone = failure instanceof ApiFailure && failure.code === "not_found";
    return <Screen title="参加できません"><main className="room-stop stack"><p role="alert">{gone ? "このIDのルームは見つかりません。IDが新しくなっていないか、会場の画面を確かめてください。" : errorText(failure)}</p><JoinForm /></main></Screen>;
  }
  if (!room) return <Screen title="bolide3"><main className="room-stop"><p role="status">ルームを開いています。</p></main></Screen>;

  const length = commentLength(cleanComment(text));
  const wait = Math.max(0, Math.ceil((readyAt - now) / 1000));
  const ready = room.open && !busy && wait === 0 && length > 0 && length <= room.maxLength;

  const insert = (piece: string) => {
    const el = input.current!;
    const start = el.selectionStart, end = el.selectionEnd;
    setText(text.slice(0, start) + piece + text.slice(end));
    setError(null);
    // 欄を選んでいないときに位置を動かすと、iPhone でキーボードが開いてしまう
    if (document.activeElement === el) requestAnimationFrame(() => el.setSelectionRange(start + piece.length, start + piece.length));
  };
  // 2つの時刻を同じ値から作る。ずれると、間隔が0秒でも待ち時間が残ったままになる
  const waitFor = (ms: number) => { const at = Date.now(); setNow(at); setReadyAt(at + ms); };
  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.post(code, { text, big, clientId });
      setSent((list) => [{ key: Date.now(), text: result.text, at: new Date() }, ...list].slice(0, 50));
      // 送っているあいだに打ち始めた次の文は消さない
      setText((current) => (current === text ? "" : current));
      waitFor(room.intervalSec * 1000);
    } catch (e) {
      if (e instanceof ApiFailure && (e.code === "too_fast" || e.code === "too_many") && e.detail.retryAfterMs) {
        waitFor(e.detail.retryAfterMs);
      }
      if (e instanceof ApiFailure && e.code === "room_closed") setRoom({ ...room, open: false });
      else if (e instanceof ApiFailure && e.code === "not_found") setFailure(e);
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const palettes = [
    ...(room.allowStamps ? [{ key: "stamp" as const, label: "動くスタンプ", content: <StampPalette onPick={insert} /> }] : []),
    ...(room.allowEmoji ? [{ key: "emoji" as const, label: "絵文字", content: <div className="pal">{EMOJI.map((e) => <button key={e} type="button" className="btn" onClick={() => insert(e)}>{e}</button>)}</div> }] : []),
  ];
  return (
    <Screen title={room.name} info={<div className="room-info"><span><Lamp state={room.open ? "on" : "wait"} />{room.open ? "受付中" : "受付停止中"}</span><span>ID: <RoomIdText id={code} /></span></div>}>
      <main className="room-log">
        {sent.length === 0 && <p className="room-empty">{room.open ? "下の欄から送ると、会場の画面に流れます。送ったコメントはここに残ります。" : ""}</p>}
        <ul aria-live="polite" aria-label="送ったコメント">{sent.map((s) => <li key={s.key}><time>{time(s.at)}</time><span><CommentText text={s.text} /></span></li>)}</ul>
      </main>
      {/* 押しても入力欄から離れないようにし、キーボードを開いたまま続けて送れるようにする */}
      <form className="room-form" onSubmit={send} onPointerDown={(e) => { if ((e.target as Element).closest("button")) e.preventDefault(); }} onMouseDown={(e) => { if ((e.target as Element).closest("button")) e.preventDefault(); }}>
        {!room.open && <p className="notice" role="status">いまは受付を止めています。再開したら、この画面を開き直してください。</p>}
        {error && <p className="notice bad" role="alert">{error}</p>}
        {hasStamp(text) && <div className="room-look"><span className="sr">流れる見た目: </span><CommentText text={text} /></div>}
        <div className="room-line">
          <textarea ref={input} className="in" rows={1} aria-label="コメント" enterKeyHint="send" placeholder="コメントを入力" value={text} onChange={(e) => { setText(e.target.value); setError(null); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <button type="submit" className="btn main" disabled={!ready}>{busy ? "送信中" : wait > 0 ? `あと${wait}秒` : "流す"}</button>
        </div>
        <div className="room-opts"><Check checked={big} onChange={setBig}>絵文字だけなら大きく流す</Check><span className={length > room.maxLength ? "over" : ""}>{length} / {room.maxLength}<span className="sr">文字</span></span></div>
        {palettes.length > 0 && <Tabs active={palettes.some((p) => p.key === tab) ? tab : palettes[0]!.key} onSelect={setTab} items={palettes} />}
        <LegalLinks />
      </form>
    </Screen>
  );
};
