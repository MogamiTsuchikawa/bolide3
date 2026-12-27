import { parseComment } from "@bolide3/shared";
import { Confetti } from "./confetti.ts";
import { createStamp } from "./sprites.tsx";

export type FlowOptions = {
  /** 文字の大きさ (px) */
  size: number;
  /** 画面を横切る秒数 */
  sec: number;
  lanes: number;
  /** 上から何割の範囲に流すか (0〜1) */
  area: number;
  colors: string[];
  edge: boolean;
  animateStamps: boolean;
  confetti: boolean;
};

export type FlowItem = { text: string; big?: boolean; confetti?: boolean };

const MAX_ACTIVE = 150;
const BIG_SCALE = 2.4;

/** 使っていない行を優先して選ぶ。すべて埋まっていれば最も空いている行にする */
export const pickLane = (busy: readonly number[], random: number): number => {
  const min = Math.min(...busy);
  const candidates = busy.flatMap((n, i) => (n === min ? [i] : []));
  return candidates[Math.min(candidates.length - 1, Math.floor(random * candidates.length))] ?? 0;
};

/** コメントを右から左へ流す。React を通さず直接 DOM を動かし、数が増えても重くならないようにする */
export class Flow {
  private busy: number[] = [];
  private active = new Set<Animation>();
  private confetti: Confetti;
  private root: HTMLElement;
  options: FlowOptions;

  constructor(root: HTMLElement, options: FlowOptions) {
    this.root = root;
    this.options = options;
    this.confetti = new Confetti(root);
  }

  push({ text, big = false, confetti = true }: FlowItem) {
    const { root, options: o } = this;
    const width = root.clientWidth;
    if (!width) return;
    const segments = parseComment(text);
    if (confetti && o.confetti && segments.some((s) => s.type === "stamp" && s.name === "cracker")) this.confetti.burst();
    if (this.active.size >= MAX_ACTIVE) return;

    const el = document.createElement("div");
    el.className = `fl${o.edge ? " edge" : ""}${o.animateStamps ? "" : " still"}`;
    el.append(...segments.map((s) => (s.type === "stamp" ? createStamp(s.name) : s.text)));
    el.style.fontSize = `${o.size * (big ? BIG_SCALE : 1)}px`;
    el.style.color = o.colors[Math.floor(Math.random() * o.colors.length)] ?? "#fff";

    this.busy.length = o.lanes;
    for (let i = 0; i < o.lanes; i++) this.busy[i] ??= 0;
    const lane = pickLane(this.busy, Math.random());
    root.append(el);
    const area = root.clientHeight * o.area;
    el.style.top = `${Math.max(0, Math.min((lane * area) / o.lanes, root.clientHeight - el.offsetHeight))}px`;
    this.busy[lane]!++;

    const animation = el.animate(
      [{ transform: `translateX(${width}px)` }, { transform: `translateX(${-el.offsetWidth}px)` }],
      { duration: o.sec * 1000 },
    );
    this.active.add(animation);
    const done = () => {
      el.remove();
      this.active.delete(animation);
      if (this.busy[lane]) this.busy[lane]--;
    };
    animation.onfinish = done;
    animation.oncancel = done;
  }

  destroy() {
    for (const animation of [...this.active]) animation.cancel();
    this.confetti.destroy();
  }
}
