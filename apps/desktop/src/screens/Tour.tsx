import { useEffect, useLayoutEffect, useRef, useState } from "react";

const STEPS = [
  ["tour-code", "ここにルームIDを入れます。緑のランプがついたら、つながっています。"],
  ["tour-preview", "設定を変えると、この画面ですぐに確かめられます。"],
  ["tour-tabs", "速さ、色、絵文字、流す画面はここで切り替えます。"],
  ["tour-start", "スタートを押すと、発表の画面にコメントが流れはじめます。"],
] as const;

export const Tour = ({ onTab, onClose }: { onTab: () => void; onClose: () => void }) => {
  const [step, setStep] = useState(0);
  const [place, setPlace] = useState({ left: 0, top: 0 });
  const tip = useRef<HTMLDivElement>(null);
  useEffect(onTab, []);
  useLayoutEffect(() => {
    const target = document.getElementById(STEPS[step]![0]);
    if (!target || !tip.current) return;
    target.classList.add("lit");
    const r = target.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = tip.current;
    const beside = r.right + 14 + w < innerWidth - 8;
    setPlace({
      left: beside ? r.right + 14 : Math.min(r.left + 40, innerWidth - w - 14),
      top: Math.min(beside ? r.top : r.bottom + 14, innerHeight - h - 14),
    });
    return () => target.classList.remove("lit");
  }, [step]);
  const last = step === STEPS.length - 1;
  return (
    <div ref={tip} className="tip" role="dialog" aria-label="使いかた" style={place} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <p>{step + 1}/{STEPS.length} {STEPS[step]![1]}</p>
      <div className="row end">
        <button type="button" className="btn" onClick={onClose}>閉じる</button>
        <button type="button" className="btn main" autoFocus onClick={() => (last ? onClose() : setStep(step + 1))}>{last ? "おわり" : "次へ"}</button>
      </div>
    </div>
  );
};
