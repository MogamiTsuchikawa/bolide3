// 16x16 のドット絵スタンプ。1文字が1ドットで、色は STAMP_COLORS を参照する
export type Frame = string[][];

export const STAMP_COLORS: Record<string, string> = { K:"#000", R:"#e01010", O:"#ff8000", Y:"#ffe000", W:"#fff", G:"#20b020", D:"#0a6a0a", B:"#3060ff", M:"#801010", P:"#ff8090", w:"#fff" };
const blank = (): Frame => Array.from({ length: 16 }, () => Array(16).fill("."));
const full = (rows: string[], top = 0): Frame => { const g = blank(); rows.forEach((r, y) => [...r].forEach((c, x) => { if (g[y + top] && x < 16) g[y + top]![x] = c; })); return g; };
const mirror = (rows: string[], top = 0, alt = "R"): Frame => full(rows.map(r => r.padEnd(8, ".") + [...r.padEnd(8, ".")].reverse().map(c => c === "w" ? alt : c).join("")), top);
const swap = (g: Frame, map: Record<string, string>): Frame => g.map(r => r.map(c => map[c] || c));
const flip = (g: Frame): Frame => g.map(r => [...r].reverse());
const shift = (g: Frame, dy: number): Frame => g.map((_, y) => g[y - dy] ? [...g[y - dy]!] : Array(16).fill("."));
const outline = (g: Frame): Frame => g.map((r, y) => r.map((c, x) => c !== "." ? c : ([[0,1],[1,0],[0,-1],[-1,0]] as const).some(([a, b]) => (g[y + a]?.[x + b] ?? ".") !== ".") ? "K" : "."));

const heart = mirror(["..KKKK..",".KRRRRK.","KRwwRRRK","KRwRRRRR","KRRRRRRR","KRRRRRRR","KRRRRRRR",".KRRRRRR","..KRRRRR","...KRRRR","....KRRR",".....KRR","......KR",".......K"], 1);
const heartS = mirror(["...KKK..","..KRRRK.","..KwRRRK","..KRRRRR","..KRRRRR","...KRRRR","....KRRR",".....KRR","......KR",".......K"], 3);
const face = (m: string[]) => mirror([".....KKK","...KKYYY","..KYYYYY",".KYYYYYY",".KYYKKYY","KYYKYYKY","KYYYYYYY","KYYYYYYY","KYYYYYYY",...m,"..KYYYYY","...KKYYY",".....KKK"], 0, "Y");
const star = mirror([".......K","......KY","......KY",".....KYY",".....KYY","KKKKKYYY","KYYYYYYY",".KYYYYYY","..KYYYYY","...KYYYY","...KYYYY","..KYYYYY","..KYYYKK",".KYYKK..",".KKK...."]);
const fire = full(["........R.......",".......RR.......","......RRR.......","......RRRR..R...","..R..RRORR.RR...","..RR.RROORRRR...",".RRRRROOORRORR..",".RRORROOOOROORR.",".RROOROOYOOOORR.","RROOOOOYYOOOORR.","RROOOOYYYYOOORR.","RROOOYYYYYYOORR.",".RROOYYWWYYOORR.",".RRROYYWWYYORR..","..RRROYYYYORR...","....RRRRRRRR...."]);
const ques = full(["................","................",".....BBBBBB.....","....BBBBBBBB....","...BBB....BBB...","...BBB....BBB...","..........BBB...",".........BBB....","........BBB.....",".......BBB......",".......BBB......","................",".......BBB......",".......BBB......"]);
const eights = (off: number[]): Frame => { const g = blank(); off.forEach((o, i) => ["WWWW","W..W","W..W","WWWW","W..W","W..W","WWWW"].forEach((r, y) => [...r].forEach((c, x) => { if (c !== ".") g[y + 3 + o]![x + 1 + i * 5] = c; }))); return outline(g); };
const grass = (lean: number): Frame => { const g = blank(); ([[1,6],[4,9],[7,7],[10,10],[13,6]] as const).forEach(([x, h]) => { for (let i = 0; i < h; i++) { const dx = Math.round(lean * (i / h) ** 2 * 2); for (let k = 0; k < (i > h * .6 ? 1 : 2); k++) { const xx = x + dx + k; if (xx > 0 && xx < 15) g[13 - i]![xx] = k ? "D" : "G"; } } }); return outline(g); };
const meteor = (len: number): Frame => { const g = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const px = x - 5, py = y - 10, u = (px - py) / Math.SQRT2, d = Math.abs(px + py) / Math.SQRT2, r = Math.hypot(px, py); const t = u / len, w = 4.7 * (1 - t); if (r < 1.9) g[y]![x] = "W"; else if (r < 3.3) g[y]![x] = "Y"; else if (r < 4.7) g[y]![x] = "O"; else if (u > 0 && t < 1 && d < w) g[y]![x] = d < w * .3 && t < .6 ? "Y" : d < w * .65 ? "O" : "R"; } return g; };

// クラッカー: 円すい + 飛び出す紙吹雪 (g は広がり具合 0〜1、null で発射前)
const BITS: [number, number, string][] = [[0,-1,"R"],[.35,-.95,"Y"],[.72,-.7,"B"],[.95,-.35,"P"],[1,0,"G"],[.2,-.55,"W"],[.6,-.25,"Y"],[.5,-.6,"R"],[.85,-.85,"O"]];
const cracker = (g: number | null, fall = 0): Frame => { let c = blank(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const u = (x - 1 - (y - 14)) / Math.SQRT2, d = Math.abs(x - 1 + (y - 14)) / Math.SQRT2; if (u >= 0 && u < 9.5 && d <= .5 + u * .4) c[y]![x] = Math.floor(u / 2) % 2 ? "R" : "Y"; }
  c = outline(c);
  if (g !== null) BITS.forEach(([a, b, k]) => { const x = Math.round(8 + a * 7 * g), y = Math.round(7 + b * 7 * g + fall); const row = c[y]; if (row?.[x] === ".") { row[x] = k; if (g > .6 && row[x + 1] === ".") row[x + 1] = k; } }); return c; };

export const STAMPS = {
  cracker: { label: "クラッカー", frames: [cracker(null), cracker(.45), cracker(.8), cracker(1), cracker(1, 2)] },
  meteor: { label: "火球", frames: [meteor(13.5), meteor(11), meteor(12.5)] },
  heart: { label: "ハート", frames: [heart, heartS] },
  laugh: { label: "笑い", frames: [face(["KYKKKKKK","KYKMMMMM",".KYKMMPP",".KYYKKKK"]), face(["KYYYYYYY","KYKKKKKK",".KYKMMMM",".KYYKKKK"])] },
  kusa: { label: "草", frames: [grass(-1), grass(0), grass(1), grass(0)] },
  clap: { label: "888", frames: [eights([0,3,0]), eights([3,0,3])] },
  fire: { label: "炎", frames: [fire, flip(fire)] },
  star: { label: "星", frames: [star, swap(star, { Y:"W" }), swap(star, { Y:"O" })] },
  hatena: { label: "質問", frames: [outline(ques), outline(shift(ques, -1))] },
} satisfies Record<string, { label: string; frames: Frame[] }>;

export type StampName = keyof typeof STAMPS;
export const STAMP_NAMES = Object.keys(STAMPS) as StampName[];
export const isStampName = (name: string): name is StampName => Object.hasOwn(STAMPS, name);
