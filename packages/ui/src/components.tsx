import { readRoomIdInput, ROOM_ID_LENGTH, STAMP_NAMES, STAMPS, type StampName } from "@bolide3/shared";
import { useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Flow, type FlowItem, type FlowOptions } from "./flow.ts";
import { Stamp } from "./sprites.tsx";

const kind = (c: string) => (/[0-9]/.test(c) ? "nu" : /[a-z]/.test(c) ? "lo" : "up");

/** 大文字は黒、小文字は青、数字は赤で表示する */
export const RoomIdText = ({ id }: { id: string }) => (
  <span className="idtext">{[...id].map((c, i) => <span key={i} className={kind(c)}>{c}</span>)}</span>
);

export const CodeInput = ({ value, onChange, autoFocus }: { value: string; onChange: (value: string, rejected: string | null) => void; autoFocus?: boolean }) => {
  const composing = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (raw: string) => {
    const next = readRoomIdInput(raw);
    onChange(next.value, next.rejected);
  };
  return (
    <div className="code">
      {Array.from({ length: ROOM_ID_LENGTH }, (_, i) => (
        <b key={i} className={`${value[i] ? kind(value[i]) : ""}${i === value.length ? " cur" : ""}`}>{value[i]}</b>
      ))}
      <input
        aria-label="ルームID" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} autoFocus={autoFocus}
        value={draft ?? value}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={(e) => { composing.current = false; setDraft(null); commit(e.currentTarget.value); }}
        onChange={(e) => (composing.current ? setDraft(e.target.value) : commit(e.target.value))}
      />
    </div>
  );
};

type WinProps = { title: ReactNode; icon?: boolean; className?: string; onClose?: () => void; onMinimize?: () => void; drag?: boolean; status?: ReactNode; children: ReactNode };
export const Win = ({ title, icon, className = "", onClose, onMinimize, drag, status, children }: WinProps) => {
  const region = drag ? { "data-tauri-drag-region": true } : {};
  return (
    <section className={`win ${className}`}>
      <div className="title" {...region}>
        {icon && <Stamp name="meteor" size={18} />}
        <h2 {...region}>{title}</h2>
        {onMinimize && <button type="button" className="min" aria-label="最小化" onClick={onMinimize} />}
        {onClose && <button type="button" className="close" aria-label="閉じる" onClick={onClose} />}
      </div>
      {children}
      {status && <div className="status">{status}</div>}
    </section>
  );
};

export const Modal = ({ title, onClose, children }: { title: string; onClose?: () => void; children: ReactNode }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose?.(); }}>
      <Win title={<span id={id}>{title}</span>} onClose={onClose}><div className="body">{children}</div></Win>
    </dialog>
  );
};

export const WarningIcon = () => (
  <svg width="36" height="36" viewBox="0 0 16 16" shapeRendering="crispEdges" className="fix" aria-hidden="true">
    <path d="M7 1h2v2h1v2h1v2h1v2h1v2h1v2h1v2H1v-2h1v-2h1V9h1V7h1V5h1V3h1z" fill="#ffe000" stroke="#000" />
    <path d="M7 5h2v5H7zM7 11h2v2H7z" />
  </svg>
);

export const Alert = ({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) => (
  <Modal title={title} onClose={onClose}>
    <div className="msg"><WarningIcon /><p>{children}</p></div>
    <div className="row end"><button type="button" className="btn main" autoFocus onClick={onClose}>OK</button></div>
  </Modal>
);

export type TabItem<K extends string> = { key: K; label: string; content: ReactNode };
export const Tabs = <K extends string>({ items, active, onSelect, id }: { items: TabItem<K>[]; active: K; onSelect: (key: K) => void; id?: string }) => {
  const base = useId();
  const move = (step: number) => {
    const next = items[(items.findIndex((t) => t.key === active) + step + items.length) % items.length]!;
    onSelect(next.key);
    document.getElementById(`${base}-${next.key}`)?.focus();
  };
  return (
    <div>
      <div className="tabs" role="tablist" id={id} onKeyDown={(e) => { if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); }}>
        {items.map((t) => (
          <button key={t.key} id={`${base}-${t.key}`} type="button" role="tab" className="tab" aria-selected={t.key === active} tabIndex={t.key === active ? 0 : -1} onClick={() => onSelect(t.key)}>{t.label}</button>
        ))}
      </div>
      <div className="sheet" role="tabpanel" aria-labelledby={`${base}-${active}`}>{items.find((t) => t.key === active)?.content}</div>
    </div>
  );
};

export const Check = ({ type = "checkbox", checked, onChange, name, children }: { type?: "checkbox" | "radio"; checked: boolean; onChange: (checked: boolean) => void; name?: string; children: ReactNode }) => (
  <label className="ck"><input type={type} name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
);

export const Lamp = ({ state }: { state: "on" | "wait" | "off" }) => <i className={`lamp${state === "on" ? "" : ` ${state}`}`} aria-hidden="true" />;

export const EMOJI = ["👏", "😂", "🎉", "👍", "❤️", "🔥", "😮", "🤔", "🙏", "🙌", "😭", "💯", "☕", "🍣", "👀", "✨"];

export const StampPalette = ({ onPick, emoji = [] }: { onPick: (text: string) => void; emoji?: string[] }) => (
  <div className="pal">
    {STAMP_NAMES.map((name: StampName) => <button key={name} type="button" className="btn" title={STAMPS[name].label} onClick={() => onPick(`:${name}:`)}><Stamp name={name} /></button>)}
    {emoji.map((e) => <button key={e} type="button" className="btn" onClick={() => onPick(e)}>{e}</button>)}
  </div>
);

export const DEFAULT_COLORS = ["#ffffff", "#ffff00", "#00ffff", "#ff80c0", "#80ff80"];
export const DEFAULT_FLOW: FlowOptions = { size: 48, sec: 9, lanes: 8, area: 1, colors: DEFAULT_COLORS, edge: true, animateStamps: true, confetti: true };

export type FlowHandle = { push: (item: FlowItem) => void };
export const FlowScreen = ({ options, ref, className = "", children }: { options: FlowOptions; ref: Ref<FlowHandle>; className?: string; children?: ReactNode }) => {
  const root = useRef<HTMLDivElement>(null);
  const flow = useRef<Flow | null>(null);
  useLayoutEffect(() => {
    flow.current = new Flow(root.current!, options);
    return () => { flow.current?.destroy(); flow.current = null; };
  }, []);
  useLayoutEffect(() => { if (flow.current) flow.current.options = options; }, [options]);
  useImperativeHandle(ref, () => ({ push: (item) => flow.current?.push(item) }), []);
  return <div ref={root} className={`screen ${className}`}>{children}</div>;
};

export const Monitor = ({ id, children }: { id?: string; children: ReactNode }) => (
  <div className="monitor" id={id}><div className="case">{children}</div><div className="foot" /><div className="base" /></div>
);

export const DEMO_COMMENTS = ["なるほど", ":laugh::laugh:", "もう一回お願いします", "👏👏👏", ":clap:", "わかりやすい :star:", "質問です:hatena:", ":kusa::kusa:"];

/** 見本のコメントを流し続ける。動きを減らす設定のときは流さない */
export const useDemo = (flow: { current: FlowHandle | null }, enabled = true, intervalMs = 1500) => {
  useEffect(() => {
    if (!enabled || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    const timer = setInterval(() => { if (!document.hidden) flow.current?.push({ text: DEMO_COMMENTS[i++ % DEMO_COMMENTS.length]! }); }, intervalMs);
    return () => clearInterval(timer);
  }, [enabled, intervalMs]);
};
