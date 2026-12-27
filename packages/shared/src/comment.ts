import { isStampName, type StampName } from "./stamps.ts";

export type Segment = { type: "text"; text: string } | { type: "stamp"; name: StampName };

const STAMP_TOKEN = /:([a-z]{2,16}):/g;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" });

/** ":cracker:" をスタンプに分ける。知らない名前は文字のまま残す */
export const parseComment = (text: string): Segment[] => {
  const out: Segment[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = out.at(-1);
    if (last?.type === "text") last.text += value;
    else out.push({ type: "text", text: value });
  };
  let end = 0;
  for (const match of text.matchAll(STAMP_TOKEN)) {
    const name = match[1]!;
    if (!isStampName(name)) continue;
    pushText(text.slice(end, match.index));
    out.push({ type: "stamp", name });
    end = match.index + match[0].length;
  }
  pushText(text.slice(end));
  return out;
};

/** 見た目の文字数。スタンプと結合絵文字は1文字と数える */
export const commentLength = (text: string): number =>
  parseComment(text).reduce((n, s) => n + (s.type === "stamp" ? 1 : [...segmenter.segment(s.text)].length), 0);

export const hasStamp = (text: string): boolean => parseComment(text).some((s) => s.type === "stamp");
export const hasEmoji = (text: string): boolean => parseComment(text).some((s) => s.type === "text" && EMOJI.test(s.text));

/** 絵文字とスタンプだけでできたコメントか */
export const isEmojiOnly = (text: string): boolean => {
  const segments = parseComment(text);
  return (
    segments.length > 0 &&
    segments.some((s) => s.type === "stamp" || s.text.trim() !== "") &&
    segments.every((s) => s.type === "stamp" || [...segmenter.segment(s.text)].every((g) => !g.segment.trim() || EMOJI.test(g.segment)))
  );
};

/** 制御文字と文字の向きを変える文字を除き、改行と連続する空白を1つにまとめる */
export const cleanComment = (text: string): string =>
  text
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim();
