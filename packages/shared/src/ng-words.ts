import { parseComment } from "./comment.ts";

const IGNORED = /[\s\u200b-\u200f\u2060\ufeff\u00ad]/;

const fold = (char: string): string =>
  char.toLowerCase().replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 全角/半角、大文字/小文字、ひらがな/カタカナの違いと、間に入れた空白を無視した形にする */
export const foldWord = (word: string): string =>
  [...word.normalize("NFKC")].filter((c) => !IGNORED.test(c)).map(fold).join("");

/** 比較用の文字列と、その各文字が元の何文字目かの対応を作る。スタンプは対象にしない */
const index = (chars: string[]) => {
  let folded = "";
  const source: number[] = [];
  chars.forEach((char, i) => {
    if (IGNORED.test(char)) return;
    for (const unit of fold(char)) {
      for (let k = 0; k < unit.length; k++) source.push(i);
      folded += unit;
    }
  });
  return { folded, source };
};

const prepare = (words: readonly string[]) => [...new Set(words.map(foldWord))].filter(Boolean);

export const containsNgWord = (text: string, words: readonly string[]): boolean => {
  const plain = parseComment(text).map((s) => (s.type === "text" ? s.text : "")).join("");
  const target = foldWord(plain);
  return prepare(words).some((word) => target.includes(word));
};

/** 見つかった言葉を ＊ に置き換える */
export const maskNgWords = (text: string, words: readonly string[]): string => {
  const targets = prepare(words);
  return parseComment(text)
    .map((segment) => {
      if (segment.type === "stamp") return `:${segment.name}:`;
      const chars = [...segment.text.normalize("NFKC")];
      const { folded, source } = index(chars);
      let hit = false;
      for (const word of targets) {
        for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + 1)) {
          hit = true;
          for (let i = source[at]!; i <= source[at + word.length - 1]!; i++) chars[i] = "＊";
        }
      }
      return hit ? chars.join("") : segment.text;
    })
    .join("");
};
