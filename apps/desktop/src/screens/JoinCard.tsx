import { QrCode, RoomIdText } from "@bolide3/ui";
import { SERVER_URL } from "../bridge.ts";

/** 画面の右下に出す参加案内。プレビューでは scale で実際の画面と同じ割合に縮める */
export const JoinCard = ({ roomId, scale = 1 }: { roomId: string; scale?: number }) => (
  <div className="join-at" style={{ transform: `scale(${scale})` }}>
    <div className="join">
      <QrCode text={`${SERVER_URL}/${roomId}`} size={104} />
      <div>コメントはこちら<br /><RoomIdText id={roomId} /><br />{new URL(SERVER_URL).host}</div>
    </div>
  </div>
);
