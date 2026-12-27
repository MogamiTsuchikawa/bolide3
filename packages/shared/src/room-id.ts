/** 見分けにくい文字 (0/O/o, 1/I/l, c/C, 2/Z, 5/S など) を除いた34文字 */
export const ROOM_ID_ALPHABET = "ACDEFGHJKLMNPQRTUVWXYadefhmnrty347";
export const ROOM_ID_LENGTH = 6;

const allowed = new Set(ROOM_ID_ALPHABET);

export const isRoomId = (value: string): boolean =>
  value.length === ROOM_ID_LENGTH && [...value].every((c) => allowed.has(c));

/** 偏りが出ないよう、34の倍数を超える乱数は捨てる */
export const generateRoomId = (
  random: (size: number) => Uint8Array = (size) => crypto.getRandomValues(new Uint8Array(size)),
): string => {
  const limit = 256 - (256 % ROOM_ID_ALPHABET.length);
  let id = "";
  while (id.length < ROOM_ID_LENGTH) {
    for (const byte of random(ROOM_ID_LENGTH * 2)) {
      if (byte < limit && id.length < ROOM_ID_LENGTH) id += ROOM_ID_ALPHABET[byte % ROOM_ID_ALPHABET.length];
    }
  }
  return id;
};

/** 入力や貼り付けから使える文字だけを取り出す。URL が貼られたら末尾のIDを使う */
export const readRoomIdInput = (raw: string): { value: string; rejected: string | null } => {
  const fromUrl = /^https?:\/\/[^/]+\/([^/?#]+)/.exec(raw.trim())?.[1];
  const chars = [...(fromUrl ?? raw).replace(/[\s-]/g, "").normalize("NFKC")];
  return {
    value: chars.filter((c) => allowed.has(c)).slice(0, ROOM_ID_LENGTH).join(""),
    rejected: chars.find((c) => !allowed.has(c)) ?? null,
  };
};
