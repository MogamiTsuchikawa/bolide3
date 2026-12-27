type Bit = {
  x: number; y: number; vx: number; vy: number; size: number; color: readonly [number, number, number];
  kind: "paper" | "dot" | "ribbon"; rot: number; spin: number; flip: number; flipSpeed: number; sway: number; wait: number;
};

const COLORS = [[239, 71, 111], [255, 190, 40], [38, 170, 225], [60, 190, 120], [150, 100, 230], [255, 130, 60], [250, 250, 250]] as const;
const PER_BURST = 150;
const MAX_BITS = 900;
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** 画面の左右下から飛ぶ紙吹雪。紙片は回転しながら空気抵抗を受けて落ちる */
export class Confetti {
  private canvas: HTMLCanvasElement | null = null;
  private bits: Bit[] = [];
  private frame = 0;
  private last = 0;
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  burst() {
    const { clientWidth: W, clientHeight: H } = this.root;
    if (!W || this.bits.length + PER_BURST > MAX_BITS) return;
    if (!this.canvas) {
      this.canvas = document.createElement("canvas");
      this.canvas.className = "confetti";
      this.root.append(this.canvas);
    }
    const base = Math.max(3.5, H / 62);
    for (let i = 0; i < PER_BURST; i++) {
      const left = i % 2 === 0;
      const angle = between(0.7, 1.42);
      const speed = between(1.3, 3.5) * H;
      this.bits.push({
        x: left ? 0 : W, y: H,
        vx: (left ? 1 : -1) * Math.cos(angle) * speed * Math.max(1, W / H / 1.5), vy: -Math.sin(angle) * speed,
        size: base * between(0.7, 1.3), color: COLORS[i % COLORS.length]!,
        kind: i % 9 === 0 ? "ribbon" : i % 5 === 0 ? "dot" : "paper",
        rot: between(0, 6.3), spin: between(-5, 5), flip: between(0, 6.3), flipSpeed: between(5, 13), sway: between(0, 6.3), wait: between(0, 0.12),
      });
    }
    if (!this.frame) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    const canvas = this.canvas;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { clientWidth: W, clientHeight: H } = this.root;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const dt = Math.min(0.033, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const w = Math.round(W * ratio), h = Math.round(H * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const drag = Math.exp(-2.6 * dt);
    for (const p of this.bits) {
      if ((p.wait -= dt) > 0) continue;
      p.vx *= drag;
      p.vy = p.vy * drag + H * 0.85 * dt;
      p.sway += dt * 3;
      p.x += (p.vx + Math.sin(p.sway) * H * 0.07) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.flip += p.flipSpeed * dt;
      this.draw(ctx, p);
    }
    this.bits = this.bits.filter((p) => p.y < H + 40 || p.vy < 0);
    this.frame = this.bits.length ? requestAnimationFrame(this.tick) : 0;
  };

  private draw(ctx: CanvasRenderingContext2D, p: Bit) {
    const facing = Math.cos(p.flip);
    const shade = facing > 0 ? 1 : 0.72;
    const s = p.size;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = ctx.strokeStyle = `rgb(${p.color.map((c) => Math.round(c * shade)).join(",")})`;
    if (p.kind === "ribbon") {
      ctx.lineWidth = s * 0.55;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) ctx.lineTo(Math.sin((i / 16) * 9 + p.flip * 0.6) * s * 0.9, (i / 16 - 0.5) * s * 6);
      ctx.stroke();
    } else {
      ctx.scale(1, Math.max(0.08, Math.abs(facing)));
      if (p.kind === "dot") {
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-s * 0.8, -s * 0.5, s * 1.6, s);
    }
    ctx.restore();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.bits = [];
    this.canvas?.remove();
    this.canvas = null;
  }
}
