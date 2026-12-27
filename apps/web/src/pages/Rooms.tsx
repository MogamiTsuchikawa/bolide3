import { Alert, Lamp, Modal, RoomIdText, Win } from "@bolide3/ui";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { api, ApiFailure, errorText, session, type OwnerRoom } from "../api.ts";

type Listed = OwnerRoom & { comments: number };
type Swap = { target: OwnerRoom; others: { id: string; name: string }[] };

const releaseText = (at: number | null) => {
  if (!at) return "";
  const days = Math.ceil((at - Date.now()) / 86_400_000);
  return days <= 1 ? "まもなく" : `あと${days}日`;
};

export default function Rooms() {
  const [, go] = useLocation();
  const [data, setData] = useState<{ maxOpenRooms: number; rooms: Listed[] } | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState<string | null>(null);
  const [swap, setSwap] = useState<Swap | null>(null);
  const [removing, setRemoving] = useState<OwnerRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const failed = (e: unknown) => {
    if (e instanceof ApiFailure && e.code === "unauthorized") go("/login", { replace: true });
    else setError(errorText(e));
  };
  const load = () => api.my.list().then(setData, failed);
  useEffect(() => {
    document.title = "ルーム一覧 - bolide3";
    void load();
    void session.get().then((me) => setEmail(me?.user.email ?? ""));
  }, []);
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    try { await task(); } catch (e) { failed(e); } finally { await load(); setBusy(false); }
  };

  const create = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const room = await api.my.create(name!.trim());
      setName(null);
      if (!room.open) await open(room);
    });
  };
  const open = async (room: OwnerRoom) => {
    try {
      await api.my.update(room.id, { open: true });
    } catch (e) {
      if (e instanceof ApiFailure && e.code === "open_limit" && e.detail.openRooms?.length) setSwap({ target: room, others: e.detail.openRooms });
      else throw e;
    }
  };
  const replace = (otherId: string) => {
    const { target } = swap!;
    setSwap(null);
    void run(async () => { await api.my.update(otherId, { open: false }); await api.my.update(target.id, { open: true }); });
  };

  const openCount = data?.rooms.filter((r) => r.open).length ?? 0;
  return (
    <Win icon title="ルーム一覧" className="mid" status={<><span>受付中 {openCount} / {data?.maxOpenRooms ?? "-"} 個</span><span>{email}</span></>}>
      <div className="body stack">
        <div className="row">
          <button type="button" className="btn main" disabled={!data || busy} onClick={() => setName("")}>新しいルーム</button>
          <button type="button" className="btn" style={{ marginLeft: "auto" }} onClick={() => void session.signOut().then(() => go("/"))}>ログアウト</button>
        </div>
        <div className="in tbl rooms">
          {!data ? <p className="empty" role="status">読み込んでいます。</p> : data.rooms.length === 0 ? <p className="empty">まだルームがありません。「新しいルーム」を押すと、参加用の6文字のIDができます。</p> : (
            <table><thead><tr><th>ルーム名</th><th>ID</th><th>受付</th><th>コメント</th><th>自動停止</th><th><span className="sr">操作</span></th></tr></thead>
              <tbody>{data.rooms.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/rooms/${r.id}`}>{r.name}</Link></td>
                  <td data-name="ID">{r.code ? <Link href={`/${r.code}`} title="投稿画面を開く"><RoomIdText id={r.code} /></Link> : "なし"}</td>
                  <td data-name="受付"><Lamp state={r.open ? "on" : "off"} />{r.suspended ? "管理者が停止" : r.open ? "受付中" : "停止中"}</td>
                  <td data-name="コメント">{r.comments}</td><td data-name="自動停止">{releaseText(r.releaseAt)}</td>
                  <td><div className="row nowrap">
                    <button type="button" className="btn" disabled={busy || r.suspended} onClick={() => void run(() => (r.open ? api.my.update(r.id, { open: false }) : open(r)))}>{r.open ? "止める" : "受付を始める"}</button>
                    <button type="button" className="btn" onClick={() => go(`/rooms/${r.id}`)}>設定</button>
                    <button type="button" className="btn" disabled={busy} onClick={() => setRemoving(r)}>削除</button>
                  </div></td>
                </tr>))}</tbody></table>)}
        </div>
        <p>コメントのないまま7日たつと、受付が止まってIDは使えなくなります。もう一度受付を始めると、新しいIDが出ます。</p>
      </div>
      {name !== null && <Modal title="新しいルーム" onClose={() => setName(null)}><form className="stack" onSubmit={create}>
        <label className="f"><span>ルーム名</span><input className="in" autoFocus required maxLength={60} placeholder="例: 情報工学 第13回" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <p>IDは自動で決まります。</p>
        <div className="row end"><button type="submit" className="btn main" disabled={busy || !name.trim()}>作成</button><button type="button" className="btn" onClick={() => setName(null)}>キャンセル</button></div></form></Modal>}
      {swap && <Modal title="受付を切り替えますか" onClose={() => setSwap(null)}><div className="stack">
        <p>同時に受付できるルームは{data?.maxOpenRooms}個までです。「{swap.target.name}」を始めるには、受付中のルームを止めてください。</p>
        {swap.others.map((o) => <button key={o.id} type="button" className="btn big" onClick={() => replace(o.id)}>「{o.name}」を止めて始める</button>)}
        <div className="row end"><button type="button" className="btn" onClick={() => setSwap(null)}>キャンセル</button></div></div></Modal>}
      {removing && <Modal title="ルームを削除しますか" onClose={() => setRemoving(null)}><div className="stack">
        <p>「{removing.name}」とコメントの履歴を削除します。元には戻せません。</p>
        <div className="row end"><button type="button" className="btn" onClick={() => { const { id } = removing; setRemoving(null); void run(() => api.my.remove(id)); }}>削除する</button><button type="button" className="btn main" autoFocus onClick={() => setRemoving(null)}>キャンセル</button></div></div></Modal>}
      {error && <Alert title="確かめてください" onClose={() => setError(null)}>{error}</Alert>}
    </Win>
  );
}
