import type { ConnectionState } from "../connection.ts";

export const describe = (c: ConnectionState): { lamp: "on" | "wait" | "off"; text: string } => {
  switch (c.status) {
    case "idle": return { lamp: "off", text: "6文字のIDを入れてください。" };
    case "connecting": return { lamp: "wait", text: "つないでいます" };
    case "online": return c.open ? { lamp: "on", text: `「${c.name}」につながりました` } : { lamp: "wait", text: `「${c.name}」は受付を止めています` };
    case "retrying": return { lamp: "wait", text: "接続が切れました。つなぎ直しています" };
    case "not_found": return { lamp: "off", text: "このIDのルームは見つかりません。" };
    case "blocked": return { lamp: "off", text: "まちがったIDが続いたため、10分ほど待ってからもう一度ためしてください。" };
  }
};
