import { describe, expect, test } from "vitest";
import {
  cleanComment, commentLength, containsNgWord, generateRoomId, hasEmoji, isEmojiOnly, isRoomId, maskNgWords,
  parseComment, readRoomIdInput, ROOM_ID_ALPHABET, roomSettingsSchema, STAMPS,
} from "../src/index.ts";

describe("ルームID", () => {
  test("34文字で、まぎらわしい文字を含まない", () => {
    expect(new Set(ROOM_ID_ALPHABET).size).toBe(34);
    for (const c of "0Oo1IilcCkpsSuvwxzZ25869gqbBj".replace(/[C]/g, "")) expect(ROOM_ID_ALPHABET).not.toContain(c);
  });
  test("生成したIDは常に有効で、すべての文字が出る", () => {
    const ids = Array.from({ length: 3000 }, () => generateRoomId());
    expect(ids.every(isRoomId)).toBe(true);
    expect(new Set(ids.join("")).size).toBe(34);
  });
  test("偏りの出る乱数は捨てる", () => {
    let call = 0;
    expect(generateRoomId((n) => new Uint8Array(n).fill(call++ ? 1 : 255))).toBe("CCCCCC");
  });
  test("貼り付けと使えない文字を扱う", () => {
    expect(readRoomIdInput(" A3K-7mN ")).toEqual({ value: "A3K7mN", rejected: null });
    expect(readRoomIdInput("https://bolide3.mogami.dev/A3K7mN")).toEqual({ value: "A3K7mN", rejected: null });
    expect(readRoomIdInput("A0")).toEqual({ value: "A", rejected: "0" });
    expect(isRoomId("A3K7m")).toBe(false);
  });
});

describe("コメント", () => {
  test("スタンプを取り出し、知らない名前は文字で残す", () => {
    expect(parseComment("やった:cracker:!")).toEqual([{ type: "text", text: "やった" }, { type: "stamp", name: "cracker" }, { type: "text", text: "!" }]);
    expect(parseComment(":unknown: 10:30:15")).toEqual([{ type: "text", text: ":unknown: 10:30:15" }]);
    expect(parseComment(":constructor:")).toEqual([{ type: "text", text: ":constructor:" }]);
  });
  test("見た目の文字数で数える", () => {
    expect(commentLength("👨‍👩‍👧:heart:あ")).toBe(3);
  });
  test("絵文字だけかを判定する", () => {
    expect(isEmojiOnly("👏 :clap:")).toBe(true);
    expect(isEmojiOnly("👏すごい")).toBe(false);
    expect(isEmojiOnly("123")).toBe(false);
    expect(isEmojiOnly("  ")).toBe(false);
    expect(hasEmoji("🇯🇵")).toBe(true);
    expect(hasEmoji("1#")).toBe(false);
  });
  test("改行や向きを変える文字を取り除く", () => {
    expect(cleanComment(" a\n\n\u0000b\u202ec ")).toBe("a bc");
  });
  test("スタンプの絵はすべて16x16", () => {
    for (const { frames } of Object.values(STAMPS)) for (const f of frames) { expect(f).toHaveLength(16); f.forEach((r) => expect(r).toHaveLength(16)); }
  });
});

describe("NGワード", () => {
  const words = ["ばか", "spam", "ガム"];
  test.each(["ばか", "バカ", "ﾊﾞｶ", "ば か", "ば\u200bか", "ば:star:か", "ＳＰＡＭ", "SpAm", "ｶﾞﾑ"])("%s を見つける", (t) => expect(containsNgWord(t, words)).toBe(true));
  test("関係ない言葉とスタンプ名には反応しない", () => {
    expect(containsNgWord("はかる", words)).toBe(false);
    expect(containsNgWord(":star:", ["star"])).toBe(false);
    expect(containsNgWord("何でも", ["", " "])).toBe(false);
  });
  test("伏せ字は該当部分だけ", () => {
    expect(maskNgWords("このバカ:star:です", words)).toBe("この＊＊:star:です");
    expect(maskNgWords("ﾊﾞｶだ", words)).toBe("＊＊だ");
    expect(maskNgWords("①そのまま", words)).toBe("①そのまま");
    expect(maskNgWords("aaa", ["aa"])).toBe("＊＊＊");
  });
});

test("設定は空のJSONから既定値になる", () => {
  expect(roomSettingsSchema.parse({})).toMatchObject({ ngAction: "reject", maxLength: 50, intervalSec: 3, allowConfetti: true });
});
