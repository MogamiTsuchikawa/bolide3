import { MAX_NG_WORDS, type RoomSettings as Settings } from "@bolide3/shared";
import { Alert, Check, CommentText, Modal, QrCode, RoomIdText, Tabs, Win } from "@bolide3/ui";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { api, ApiFailure, errorText, type HistoryItem, type OwnerRoom } from "../api.ts";

type Tab = "general" | "ng" | "limits" | "history";
const PAGE = 100;

export default function RoomSettings({ id }: { id: string }) {
  const [, go] = useLocation();
  const [room, setRoom] = useState<OwnerRoom | null>(null);
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tab, setTab] = useState<Tab>("general");
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"qr" | "renew" | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const accept = (r: OwnerRoom) => { setRoom(r); setName(r.name); setOpen(r.open); setSettings(r.settings); document.title = `${r.name} - bolide3`; };
  const failed = (e: unknown) => {
    if (e instanceof ApiFailure && e.code === "unauthorized") go("/login", { replace: true });
    else if (e instanceof ApiFailure && e.code === "open_limit") setError(`先に「${e.detail.openRooms?.map((r) => r.name).join("」「") ?? ""}」の受付を止めてください。`);
    else setError(errorText(e));
  };
  useEffect(() => { void api.my.get(id).then(accept, failed); }, [id]);

  if (!room || !settings) return <Win icon title="ルームの設定" className="mid"><div className="body" role="status">読み込んでいます。</div>{error && <Alert title="開けません" onClose={() => go("/rooms")}>{error}</Alert>}</Win>;

  const patch = (changes: Partial<Settings>) => setSettings({ ...settings, ...changes });
  const save = async (): Promise<boolean> => {
    setBusy(true);
    try {
      accept(await api.my.update(id, { name: name.trim(), settings, ...(open !== room.open ? { open } : {}) }));
      setMessage("保存しました。");
      return true;
    } catch (e) {
      failed(e);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const url = room.code ? `${location.origin}/${room.code}` : "";
  const copy = () => navigator.clipboard.writeText(url).then(() => setMessage("URLをコピーしました。"), () => setMessage(`コピーできませんでした。URLは ${url} です。`));
  const number = (value: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(value) || min)));

  return (
    <Win icon title={`${room.name} の設定`} className="mid" onClose={() => go("/rooms")}>
      <div className="body stack">
        <Tabs active={tab} onSelect={setTab} items={[
          { key: "general", label: "全般", content: (
            <div className="stack">
              <label className="f"><span>ルーム名</span><input className="in" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
              <fieldset><legend>ルームID</legend>{room.code ? <><div className="big-id"><RoomIdText id={room.code} /></div>
                <div className="row" style={{ marginTop: 8 }}><button type="button" className="btn" onClick={copy}>URLをコピー</button><button type="button" className="btn" onClick={() => setDialog("qr")}>QRコード</button><button type="button" className="btn" onClick={() => setDialog("renew")}>IDを作り直す</button></div></> : <p>受付を始めると、新しいIDが出ます。</p>}</fieldset>
              {room.suspended ? <p className="notice">システム管理者がこのルームを止めています。</p> : <Check checked={open} onChange={setOpen}>コメントを受け付ける</Check>}
            </div>) },
          { key: "ng", label: "NGワード", content: <NgWords settings={settings} patch={patch} /> },
          { key: "limits", label: "制限", content: (
            <div className="stack">
              <div className="two">
                <label className="f"><span>最大文字数 (1〜200)</span><input className="in" type="number" min={1} max={200} value={settings.maxLength} onChange={(e) => patch({ maxLength: number(e.target.value, 1, 200) })} /></label>
                <label className="f"><span>連続投稿の間隔 (0〜60秒)</span><input className="in" type="number" min={0} max={60} value={settings.intervalSec} onChange={(e) => patch({ intervalSec: number(e.target.value, 0, 60) })} /></label>
              </div>
              <Check checked={settings.allowEmoji} onChange={(allowEmoji) => patch({ allowEmoji })}>絵文字を使える</Check>
              <Check checked={settings.allowStamps} onChange={(allowStamps) => patch({ allowStamps })}>動くスタンプを使える</Check>
              <Check checked={settings.allowConfetti} onChange={(allowConfetti) => patch({ allowConfetti })}>クラッカーで画面に紙吹雪を出す</Check>
            </div>) },
          { key: "history", label: "履歴", content: <History room={room} onError={failed} /> },
        ]} />
        <div className="row end">
          <span role="status" className="grow">{message}</span>
          <button type="button" className="btn main" disabled={busy || !name.trim()} onClick={() => void save().then((ok) => ok && go("/rooms"))}>OK</button>
          <button type="button" className="btn" onClick={() => go("/rooms")}>キャンセル</button>
          <button type="button" className="btn" disabled={busy || !name.trim()} onClick={() => void save()}>適用</button>
        </div>
      </div>
      {dialog === "qr" && <Modal title="参加用のQRコード" onClose={() => setDialog(null)}><div className="qrbox"><QrCode text={url} size={300} /><div className="big-id"><RoomIdText id={room.code!} /></div><div>{url}</div></div></Modal>}
      {dialog === "renew" && <Modal title="IDを作り直しますか" onClose={() => setDialog(null)}><div className="stack"><p>いまのIDとQRコードはすぐに使えなくなり、つながっている画面も切れます。</p><div className="row end"><button type="button" className="btn" onClick={() => { setDialog(null); void api.my.renew(id).then((r) => { setRoom(r); setMessage("新しいIDにしました。"); }, failed); }}>作り直す</button><button type="button" className="btn main" autoFocus onClick={() => setDialog(null)}>キャンセル</button></div></div></Modal>}
      {error && <Alert title="確かめてください" onClose={() => setError(null)}>{error}</Alert>}
    </Win>
  );
}

const NgWords = ({ settings, patch }: { settings: Settings; patch: (changes: Partial<Settings>) => void }) => {
  const [word, setWord] = useState("");
  const add = () => {
    // 改行や読点で区切って、まとめて貼り付けられるようにする
    const words = word.split(/[\n,、]/).map((w) => w.trim()).filter((w) => w && w.length <= 40);
    patch({ ngWords: [...new Set([...words, ...settings.ngWords])].slice(0, MAX_NG_WORDS) });
    setWord("");
  };
  return (
    <div className="stack">
      <div className="row nowrap"><input className="in" aria-label="追加するNGワード" placeholder="追加する言葉" value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); add(); } }} /><button type="button" className="btn fix" disabled={!word.trim() || settings.ngWords.length >= MAX_NG_WORDS} onClick={add}>追加</button></div>
      <ul className="in words">{settings.ngWords.map((w) => <li key={w}>{w}<button type="button" className="btn" aria-label={`${w} を削除`} onClick={() => patch({ ngWords: settings.ngWords.filter((x) => x !== w) })}>削除</button></li>)}</ul>
      <fieldset><legend>見つかったとき</legend><div className="stack">
        <Check type="radio" name="ng" checked={settings.ngAction === "reject"} onChange={() => patch({ ngAction: "reject" })}>送信を止めて、本人に知らせる</Check>
        <Check type="radio" name="ng" checked={settings.ngAction === "mask"} onChange={() => patch({ ngAction: "mask" })}>その言葉を ＊＊ に置き換えて流す</Check>
      </div></fieldset>
      <p>全角と半角、大文字と小文字、ひらがなとカタカナは同じ言葉として扱います。</p>
    </div>
  );
};

const History = ({ room, onError }: { room: OwnerRoom; onError: (error: unknown) => void }) => {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [clearing, setClearing] = useState(false);
  const load = (before?: number) => api.my.comments(room.id, before, PAGE).then(({ comments }) => { setItems((old) => (before ? [...(old ?? []), ...comments] : comments)); setMore(comments.length === PAGE); }, onError);
  useEffect(() => { void load(); }, [room.id]);
  const time = (at: number) => new Date(at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const download = async () => {
    try {
      const all: HistoryItem[] = [];
      for (let before: number | undefined; ; before = all.at(-1)!.id) {
        const { comments } = await api.my.comments(room.id, before, 1000);
        all.push(...comments);
        if (comments.length < 1000) break;
      }
      // 表計算ソフトで開いたときに、数式として実行されないようにする
      const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
      const csv = `\ufeff日時,コメント\r\n${all.reverse().map((c) => `${cell(new Date(c.at).toLocaleString("ja-JP"))},${cell(c.text)}`).join("\r\n")}\r\n`;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      link.download = `${room.name.replace(/[\\/:*?"<>|]/g, "_")}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (e) { onError(e); }
  };
  return (
    <div className="stack">
      <p>コメントは7日後に自動で消えます。</p>
      <div className="in tbl" style={{ maxHeight: 320 }}>{!items ? <p className="empty" role="status">読み込んでいます。</p> : items.length === 0 ? <p className="empty">まだコメントはありません。</p> :
        <table><thead><tr><th>日時</th><th>コメント</th></tr></thead><tbody>{items.map((c) => <tr key={c.id}><td>{time(c.at)}</td><td className="comment"><CommentText text={c.text} /></td></tr>)}</tbody></table>}</div>
      <div className="row end">{more && <button type="button" className="btn" onClick={() => void load(items!.at(-1)!.id)}>続きを読む</button>}<button type="button" className="btn" onClick={() => void load()}>更新</button><button type="button" className="btn" disabled={!items?.length} onClick={() => void download()}>CSVで保存</button><button type="button" className="btn" disabled={!items?.length} onClick={() => setClearing(true)}>すべて消す</button></div>
      {clearing && <Modal title="履歴を消しますか" onClose={() => setClearing(false)}><div className="stack"><p>このルームのコメントをすべて消します。元には戻せません。</p><div className="row end"><button type="button" className="btn" onClick={() => { setClearing(false); void api.my.clear(room.id).then(() => load(), onError); }}>すべて消す</button><button type="button" className="btn main" autoFocus onClick={() => setClearing(false)}>キャンセル</button></div></div></Modal>}
    </div>
  );
};
