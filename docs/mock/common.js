// bolide3 モック共通処理: ドット絵スタンプ、流れる文字、6文字ID入力
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ALPHABET = "ACDEFGHJKLMNPQRTUVWXYadefhmnrty347";
const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;

const PAL = { K:"#000", R:"#e01010", O:"#ff8000", Y:"#ffe000", W:"#fff", G:"#20b020", D:"#0a6a0a", B:"#3060ff", M:"#801010", P:"#ff8090", w:"#fff" };
const blank = () => Array.from({ length: 16 }, () => Array(16).fill("."));
const full = (rows, top = 0) => { const g = blank(); rows.forEach((r, y) => [...r].forEach((c, x) => { if (g[y + top] && x < 16) g[y + top][x] = c; })); return g; };
const mirror = (rows, top = 0, alt = "R") => full(rows.map(r => r.padEnd(8, ".") + [...r.padEnd(8, ".")].reverse().map(c => c === "w" ? alt : c).join("")), top);
const swap = (g, map) => g.map(r => r.map(c => map[c] || c));
const flip = g => g.map(r => [...r].reverse());
const shift = (g, dy) => g.map((_, y) => g[y - dy] ? [...g[y - dy]] : Array(16).fill("."));
const outline = g => g.map((r, y) => r.map((c, x) => c !== "." ? c : [[0,1],[1,0],[0,-1],[-1,0]].some(([a, b]) => (g[y + a]?.[x + b] ?? ".") !== ".") ? "K" : "."));

const heart = mirror(["..KKKK..",".KRRRRK.","KRwwRRRK","KRwRRRRR","KRRRRRRR","KRRRRRRR","KRRRRRRR",".KRRRRRR","..KRRRRR","...KRRRR","....KRRR",".....KRR","......KR",".......K"], 1);
const heartS = mirror(["...KKK..","..KRRRK.","..KwRRRK","..KRRRRR","..KRRRRR","...KRRRR","....KRRR",".....KRR","......KR",".......K"], 3);
const face = m => mirror([".....KKK","...KKYYY","..KYYYYY",".KYYYYYY",".KYYKKYY","KYYKYYKY","KYYYYYYY","KYYYYYYY","KYYYYYYY",...m,"..KYYYYY","...KKYYY",".....KKK"], 0, "Y");
const star = mirror([".......K","......KY","......KY",".....KYY",".....KYY","KKKKKYYY","KYYYYYYY",".KYYYYYY","..KYYYYY","...KYYYY","...KYYYY","..KYYYYY","..KYYYKK",".KYYKK..",".KKK...."]);
const fire = full(["........R.......",".......RR.......","......RRR.......","......RRRR..R...","..R..RRORR.RR...","..RR.RROORRRR...",".RRRRROOORRORR..",".RRORROOOOROORR.",".RROOROOYOOOORR.","RROOOOOYYOOOORR.","RROOOOYYYYOOORR.","RROOOYYYYYYOORR.",".RROOYYWWYYOORR.",".RRROYYWWYYORR..","..RRROYYYYORR...","....RRRRRRRR...."]);
const ques = full(["................","................",".....BBBBBB.....","....BBBBBBBB....","...BBB....BBB...","...BBB....BBB...","..........BBB...",".........BBB....","........BBB.....",".......BBB......",".......BBB......","................",".......BBB......",".......BBB......"]);
const eights = off => { const g = blank(); off.forEach((o, i) => ["WWWW","W..W","W..W","WWWW","W..W","W..W","WWWW"].forEach((r, y) => [...r].forEach((c, x) => { if (c !== ".") g[y + 3 + o][x + 1 + i * 5] = c; }))); return outline(g); };
const grass = lean => { const g = blank(); [[1,6],[4,9],[7,7],[10,10],[13,6]].forEach(([x, h]) => { for (let i = 0; i < h; i++) { const dx = Math.round(lean * (i / h) ** 2 * 2); for (let k = 0; k < (i > h * .6 ? 1 : 2); k++) { const xx = x + dx + k; if (xx > 0 && xx < 15) g[13 - i][xx] = k ? "D" : "G"; } } }); return outline(g); };
const meteor = len => { const g = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const px = x - 5, py = y - 10, u = (px - py) / Math.SQRT2, d = Math.abs(px + py) / Math.SQRT2, r = Math.hypot(px, py); const t = u / len, w = 4.7 * (1 - t); if (r < 1.9) g[y][x] = "W"; else if (r < 3.3) g[y][x] = "Y"; else if (r < 4.7) g[y][x] = "O"; else if (u > 0 && t < 1 && d < w) g[y][x] = d < w * .3 && t < .6 ? "Y" : d < w * .65 ? "O" : "R"; } return g; };

// クラッカー: 円すい + 飛び出す紙吹雪 (g は広がり具合 0〜1、null で発射前)
const BITS = [[0,-1,"R"],[.35,-.95,"Y"],[.72,-.7,"B"],[.95,-.35,"P"],[1,0,"G"],[.2,-.55,"W"],[.6,-.25,"Y"],[.5,-.6,"R"],[.85,-.85,"O"]];
const cracker = (g, fall = 0) => { let c = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const u = (x - 1 - (y - 14)) / Math.SQRT2, d = Math.abs(x - 1 + (y - 14)) / Math.SQRT2; if (u >= 0 && u < 9.5 && d <= .5 + u * .4) c[y][x] = Math.floor(u / 2) % 2 ? "R" : "Y"; } c = outline(c);
  if (g !== null) BITS.forEach(([a, b, k]) => { const x = Math.round(8 + a * 7 * g), y = Math.round(7 + b * 7 * g + fall); if (c[y]?.[x] === ".") { c[y][x] = k; if (g > .6 && c[y][x + 1] === ".") c[y][x + 1] = k; } }); return c; };

const STAMPS = {
  cracker: ["クラッカー", [cracker(null), cracker(.45), cracker(.8), cracker(1), cracker(1, 2)]],
  meteor: ["火球", [meteor(13.5), meteor(11), meteor(12.5)]],
  heart: ["ハート", [heart, heartS]],
  laugh: ["笑い", [face(["KYKKKKKK","KYKMMMMM",".KYKMMPP",".KYYKKKK"]), face(["KYYYYYYY","KYKKKKKK",".KYKMMMM",".KYYKKKK"])]],
  kusa: ["草", [grass(-1), grass(0), grass(1), grass(0)]],
  clap: ["888", [eights([0,3,0]), eights([3,0,3])]],
  fire: ["炎", [fire, flip(fire)]],
  star: ["星", [star, swap(star, { Y:"W" }), swap(star, { Y:"O" })]],
  hatena: ["質問", [outline(ques), outline(shift(ques, -1))]],
};
const strip = frames => { const c = document.createElement("canvas"); c.width = 16 * frames.length; c.height = 16; const x = c.getContext("2d"); frames.forEach((g, f) => g.forEach((r, y) => r.forEach((v, i) => { if (PAL[v]) { x.fillStyle = PAL[v]; x.fillRect(f * 16 + i, y, 1, 1); } }))); return c.toDataURL(); };
const css = document.createElement("style");
css.textContent = Object.entries(STAMPS).map(([k, [, f]]) => `.stamp.${k}{--n:${f.length};background-image:url(${strip(f)})}`).join("\n");
document.head.append(css);
const stamp = k => { const s = document.createElement("span"); s.className = "stamp " + k; s.setAttribute("role", "img"); s.setAttribute("aria-label", STAMPS[k][0]); return s; };
$$("[data-stamp]").forEach(e => { const s = stamp(e.dataset.stamp); if (e.dataset.size) s.style.fontSize = e.dataset.size + "px"; e.replaceWith(s); });

// ":heart:" をスタンプに置き換えて描画する
const paint = (el, text) => { el.textContent = ""; text.split(/(:[a-z]+:)/).forEach(p => { const k = p.slice(1, -1); el.append(p.startsWith(":") && STAMPS[k] ? stamp(k) : p); }); return el; };

class Flow {
  constructor(el, o = {}) { this.el = el; this.busy = new Map(); this.o = { size: 26, sec: 7, lanes: 5, area: 1, colors: ["#ffffff","#ffff00","#00ffff","#ff80c0","#80ff80"], edge: true, motion: true, ...o }; }
  push(text) {
    const { el, o } = this, W = el.clientWidth; if (!W) return;
    if (o.confetti !== false && text.includes(":cracker:")) this.burst();
    const n = paint(document.createElement("div"), text);
    n.className = "fl" + (o.edge ? " edge" : "") + (o.motion ? "" : " still");
    n.style.fontSize = o.size + "px"; n.style.color = o.colors[Math.random() * o.colors.length | 0] || "#fff";
    const lanes = [...Array(o.lanes).keys()], free = lanes.filter(i => !this.busy.get(i)), pool = free.length ? free : lanes, lane = pool[Math.random() * pool.length | 0];
    n.style.top = 2 + lane * (el.clientHeight * o.area / o.lanes) + "px";
    el.append(n); this.busy.set(lane, (this.busy.get(lane) || 0) + 1);
    n.animate([{ transform: `translateX(${W}px)` }, { transform: `translateX(${-n.offsetWidth}px)` }], { duration: o.sec * 1000 }).onfinish = () => { n.remove(); this.busy.set(lane, this.busy.get(lane) - 1); };
  }
  // 画面の左右下から紙吹雪を飛ばす。紙片は回転しながら空気抵抗を受けて落ちる
  burst() {
    const { el } = this, W = el.clientWidth, H = el.clientHeight; if (!W || CALM) return;
    if (!this.cv) { this.cv = document.createElement("canvas"); this.cv.className = "confetti"; el.append(this.cv); this.bits = []; }
    const r = (a, b) => a + Math.random() * (b - a), S = Math.max(3.5, H / 62);
    const cols = [[239,71,111],[255,190,40],[38,170,225],[60,190,120],[150,100,230],[255,130,60],[250,250,250]];
    for (let i = 0; i < 150; i++) {
      const left = i % 2, ang = r(.7, 1.42), v = r(1.3, 3.5) * H;
      this.bits.push({ x: left ? 0 : W, y: H, vx: (left ? 1 : -1) * Math.cos(ang) * v * Math.max(1, W / H / 1.5), vy: -Math.sin(ang) * v, s: S * r(.7, 1.3), c: cols[i % cols.length],
        kind: i % 9 === 0 ? "ribbon" : i % 5 === 0 ? "dot" : "paper", rot: r(0, 6.3), vr: r(-5, 5), flip: r(0, 6.3), vf: r(5, 13), sway: r(0, 6.3), wait: r(0, .12) });
    }
    if (!this.run) { this.run = true; this.last = performance.now(); requestAnimationFrame(t => this.fall(t)); }
  }
  fall(now) {
    const { el, cv, bits } = this, W = el.clientWidth, H = el.clientHeight, d = devicePixelRatio || 1, dt = Math.min(.033, Math.max(0, (now - this.last) / 1000)); this.last = now;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    for (const p of bits) {
      if ((p.wait -= dt) > 0) continue;
      const k = Math.exp(-2.6 * dt); p.vx *= k; p.vy = p.vy * k + H * .85 * dt; p.sway += dt * 3;
      p.x += (p.vx + Math.sin(p.sway) * H * .07) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.flip += p.vf * dt;
      const f = Math.cos(p.flip), m = f > 0 ? 1 : .72, col = `rgb(${p.c.map(c => c * m | 0)})`, s = p.s;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = g.strokeStyle = col;
      if (p.kind === "ribbon") { g.lineWidth = s * .55; g.lineCap = "round"; g.beginPath(); for (let i = 0; i <= 16; i++) { const y = (i / 16 - .5) * s * 6, x = Math.sin(i / 16 * 9 + p.flip * .6) * s * .9; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      else { g.scale(1, Math.max(.08, Math.abs(f))); if (p.kind === "dot") { g.beginPath(); g.arc(0, 0, s * .6, 0, 7); g.fill(); } else g.fillRect(-s * .8, -s * .5, s * 1.6, s); }
      g.restore();
    }
    this.bits = bits.filter(p => p.y < H + 40 || p.vy < 0);
    if (this.bits.length) requestAnimationFrame(t => this.fall(t)); else { g.clearRect(0, 0, W, H); this.run = false; }
  }
  demo(list, ms = 1300) { if (CALM) return; let i = 0; setInterval(() => { if (!this.off && !document.hidden) this.push(list[i++ % list.length]); }, ms); }
}

const kind = c => /[0-9]/.test(c) ? "nu" : /[a-z]/.test(c) ? "lo" : "up";
const idHTML = id => `<span class="idtext">${[...id].map(c => `<span class="${kind(c)}">${c}</span>`).join("")}</span>`;
$$("[data-id]").forEach(e => e.innerHTML = idHTML(e.dataset.id));

// 6文字ID入力。使わない文字は弾いて理由を知らせる
function codeInput(el, { value = "", label = "ルームID", onChange = () => {} } = {}) {
  el.classList.add("code");
  el.innerHTML = "<b></b>".repeat(6) + `<input maxlength="12" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="${label}">`;
  const input = $("input", el), cells = $$("b", el);
  const draw = (bad = "") => { cells.forEach((c, i) => { const ch = input.value[i] || ""; c.textContent = ch; c.className = (ch ? kind(ch) : "") + (i === input.value.length ? " cur" : ""); }); onChange(input.value, bad); };
  input.addEventListener("input", () => { const raw = [...input.value.replace(/[\s-]/g, "")]; const bad = raw.filter(c => !ALPHABET.includes(c)); input.value = raw.filter(c => ALPHABET.includes(c)).join("").slice(0, 6); draw(bad[0] || ""); });
  input.value = value; draw();
  return { set(v) { input.value = v; draw(); }, get: () => input.value };
}

// タブ切り替え: .tab[data-tab] と [data-pane]
function tabs(root) { const t = $$(".tab", root); t.forEach(b => b.addEventListener("click", () => { t.forEach(o => { const on = o === b; o.setAttribute("aria-selected", on); $(`[data-pane="${o.dataset.tab}"]`, root).hidden = !on; }); })); }
$$("[data-tabs]").forEach(tabs);

// 画面切り替え: 上のボタンと [data-screen]
function screens(onShow = () => {}) {
  const btns = $$(".bar [data-go]"), show = k => { if (!$(`[data-screen="${k}"]`)) return; $$("[data-screen]").forEach(s => s.hidden = s.dataset.screen !== k); btns.forEach(b => b.setAttribute("aria-pressed", b.dataset.go === k)); onShow(k); };
  document.addEventListener("click", e => { const g = e.target.closest("[data-go]"); if (g) show(g.dataset.go); });
  show(location.hash.slice(1) && $(`[data-screen="${location.hash.slice(1)}"]`) ? location.hash.slice(1) : btns[0].dataset.go);
  return show;
}
