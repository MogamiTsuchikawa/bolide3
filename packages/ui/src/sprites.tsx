import { parseComment, STAMP_COLORS, STAMP_NAMES, STAMPS, type Frame, type StampName } from "@bolide3/shared";

const drawStrip = (frames: Frame[]): string => {
  const canvas = document.createElement("canvas");
  canvas.width = 16 * frames.length;
  canvas.height = 16;
  const ctx = canvas.getContext("2d")!;
  frames.forEach((frame, f) =>
    frame.forEach((row, y) =>
      row.forEach((color, x) => {
        const fill = STAMP_COLORS[color];
        if (!fill) return;
        ctx.fillStyle = fill;
        ctx.fillRect(f * 16 + x, y, 1, 1);
      }),
    ),
  );
  return canvas.toDataURL();
};

let installed = false;
/** スタンプの絵を CSS に1度だけ登録する */
export const installStamps = () => {
  if (installed) return;
  installed = true;
  const sheet = document.createElement("style");
  sheet.textContent = STAMP_NAMES.map((name) => {
    const { frames } = STAMPS[name];
    return `.stamp.${name}{--n:${frames.length};background-image:url(${drawStrip(frames)})}`;
  }).join("\n");
  document.head.append(sheet);
};

export const createStamp = (name: StampName): HTMLSpanElement => {
  const el = document.createElement("span");
  el.className = `stamp ${name}`;
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", STAMPS[name].label);
  return el;
};

export const Stamp = ({ name, size }: { name: StampName; size?: number }) => (
  <span className={`stamp ${name}`} role="img" aria-label={STAMPS[name].label} style={size ? { fontSize: size } : undefined} />
);

export const CommentText = ({ text }: { text: string }) => (
  <span>{parseComment(text).map((s, i) => (s.type === "stamp" ? <Stamp key={i} name={s.name} /> : s.text))}</span>
);
