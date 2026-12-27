import { Alert, Lamp, Modal, RoomIdText, Win } from "@bolide3/ui";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api, errorText, type AdminLog, type AdminMail, type AdminRoom, type AdminUser, type AdminWord } from "../api.ts";
import { site } from "../../site.config.ts";

type Section = "rooms" | "users" | "mails" | "words" | "logs";
const SECTIONS: [Section, string][] = [["rooms", "ルーム"], ["users", "ユーザー"], ["mails", "問い合わせ"], ["words", "共通NGワード"], ["logs", "操作ログ"]];
type Data = { rooms: AdminRoom[] } | { users: AdminUser[] } | { mails: AdminMail[] } | { words: AdminWord[] } | { logs: AdminLog[] };
type Confirm = { title: string; text: string; action: string; run: () => Promise<unknown> };
const date = (at: number) => new Date(at).toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" });

const Table = ({ heads, children, empty }: { heads: string[]; children: ReactNode[]; empty: string }) =>
  children.length ? <table><thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table> : <p className="empty">{empty}</p>;

export default function Admin() {
  const [email, setEmail] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [section, setSection] = useState<Section>("rooms");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [unread, setUnread] = useState(0);
  const [mail, setMail] = useState<(AdminMail & { text: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const load = (target = section, q = query) =>
    ({ rooms: () => api.admin.rooms(q), users: () => api.admin.users(q), mails: () => api.admin.mails(q), words: api.admin.words, logs: api.admin.logs })[target]().then((d: Data) => setData(d), (e: unknown) => setError(errorText(e)));
  useEffect(() => {
    document.title = "システム管理 - bolide3";
    void api.admin.me().then((me) => { setEmail(me.email); setUnread(me.unread); void load(); }, () => setDenied(true));
  }, []);
  const choose = (next: Section) => { setSection(next); setQuery(""); setData(null); void load(next, ""); };
  const run = async (task: () => Promise<unknown>) => { try { await task(); } catch (e) { setError(errorText(e)); } await load(); };
  const refreshUnread = () => api.admin.me().then((me) => setUnread(me.unread), () => {});
  const openMail = async (m: AdminMail) => {
    try {
      const { text } = await api.admin.mail(m.id);
      setMail({ ...m, text });
      if (!m.read) await api.admin.markMail(m.id, true);
    } catch (e) { setError(errorText(e)); }
    await Promise.all([load(), refreshUnread()]);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (section !== "words") return void load();
    const word = query.trim();
    if (word) void run(async () => { await api.admin.addWord(word); setQuery(""); });
  };

  if (denied) return <Win icon title="システム管理" className="narrow"><div className="body"><p>この画面はシステム管理者だけが使えます。</p></div></Win>;
  if (!email) return <Win icon title="システム管理" className="narrow"><div className="body" role="status">権限を確かめています。</div></Win>;

  const count = data ? Object.values(data)[0]!.length : 0;
  return (
    <Win icon title="システム管理" className="wide" status={<><span>Cloudflare Access: {email}</span><span>{count} 件{count === 100 && " (新しい順に100件まで)"}</span></>}>
      <div className="body split">
        <ul className="in tree">{SECTIONS.map(([key, label]) => <li key={key}><button type="button" aria-current={key === section} onClick={() => choose(key)}>{label}{key === "mails" && unread > 0 && ` (${unread})`}</button></li>)}</ul>
        <div className="stack">
          {section !== "logs" && <form className="row nowrap" onSubmit={submit}><input className="in" aria-label={section === "words" ? "追加する言葉" : "検索"} placeholder={section === "words" ? "すべてのルームで止める言葉" : section === "rooms" ? "ルーム名、ID、メールアドレス" : section === "mails" ? "件名、差出人、本文" : "メールアドレス、名前"} maxLength={section === "words" ? 40 : 100} value={query} onChange={(e) => setQuery(e.target.value)} /><button type="submit" className="btn fix">{section === "words" ? "追加" : "検索"}</button></form>}
          <div className="in tbl" style={{ minHeight: 260 }}>
            {!data && <p className="empty" role="status">読み込んでいます。</p>}
            {data && "rooms" in data && <Table heads={["ルーム名", "ID", "作成者", "接続", "状態", "操作"]} empty="ルームはありません。">{data.rooms.map((r) => (
              <tr key={r.id}><td>{r.name}</td><td>{r.code ? <RoomIdText id={r.code} /> : "なし"}</td><td>{r.owner}</td><td>{r.viewers}</td><td><Lamp state={r.open ? "on" : "off"} />{r.suspended ? "管理者が停止" : r.open ? "受付中" : "停止中"}</td>
                <td><button type="button" className="btn" onClick={() => (r.suspended ? void run(() => api.admin.room(r.id, false)) : setConfirm({ title: "ルームを停止しますか", text: `「${r.name}」の受付を止め、IDを使えなくします。停止を解除するまで、作成者は再開できません。`, action: "停止する", run: () => api.admin.room(r.id, true) }))}>{r.suspended ? "停止を解除" : "停止する"}</button></td></tr>))}</Table>}
            {data && "users" in data && <Table heads={["メールアドレス", "ログイン方法", "ルーム", "受付できる数", "登録日", "操作"]} empty="ユーザーはいません。">{data.users.map((u) => (
              <tr key={u.id}><td>{u.email}{!u.verified && " (未確認)"}</td><td>{u.providers.map((p) => (p === "google" ? "Google" : "メール")).join("、")}</td><td>{u.openRooms} 受付中 / {u.rooms}</td>
                <td><Limit key={u.maxOpenRooms} user={u} onSave={(maxOpenRooms) => run(() => api.admin.user(u.id, { maxOpenRooms }))} /></td><td>{date(u.createdAt)}</td>
                <td><button type="button" className="btn" onClick={() => (u.suspended ? void run(() => api.admin.user(u.id, { suspended: false })) : setConfirm({ title: "利用を停止しますか", text: `${u.email} をログアウトさせ、受付中のルームをすべて止めます。`, action: "停止する", run: () => api.admin.user(u.id, { suspended: true }) }))}>{u.suspended ? "停止を解除" : "利用を停止"}</button> <button type="button" className="btn" onClick={() => setConfirm({ title: "アカウントを削除しますか", text: `${u.email} のアカウント、ルーム、コメントの履歴をすべて消します。元には戻せません。`, action: "削除する", run: () => api.admin.removeUser(u.id) })}>削除</button></td></tr>))}</Table>}
            {data && "mails" in data && <Table heads={["日時", "差出人", "件名", "操作"]} empty="問い合わせはありません。">{data.mails.map((m) => (
              <tr key={m.id} className={m.read ? "" : "unread"}><td>{date(m.receivedAt)}</td><td>{m.fromName || m.fromAddress}</td><td className="comment">{m.subject || "(件名なし)"}</td><td><button type="button" className="btn" onClick={() => void openMail(m)}>開く</button></td></tr>))}</Table>}
            {data && "words" in data && <Table heads={["言葉", "登録者", "操作"]} empty="共通NGワードはありません。">{data.words.map((w) => <tr key={w.id}><td>{w.word}</td><td>{w.createdBy}</td><td><button type="button" className="btn" onClick={() => void run(() => api.admin.removeWord(w.id))}>削除</button></td></tr>)}</Table>}
            {data && "logs" in data && <Table heads={["日時", "操作", "対象", "担当"]} empty="操作の記録はありません。">{data.logs.map((l) => <tr key={l.id}><td>{date(l.createdAt)}</td><td>{l.action}</td><td>{l.target}</td><td>{l.actor}</td></tr>)}</Table>}
          </div>
          {section === "mails" && site.contact && <p>{site.contact} に届いたメールです。1年たつと自動で消えます。</p>}
          {section === "users" && <p>受付できる数を減らしても、いま受付中のルームは止まりません。次に始めるときから効きます。</p>}
        </div>
      </div>
      {mail && <Modal title={mail.subject || "(件名なし)"} onClose={() => setMail(null)}><div className="stack">
        <div>差出人: {mail.fromName} &lt;{mail.fromAddress}&gt;<br />日時: {date(mail.receivedAt)}</div>
        <div className="in mail">{mail.text || "本文はありません。"}</div>
        {mail.attachments.length > 0 && <p>添付ファイル (中身は保存していません): {mail.attachments.join("、")}</p>}
        <p>差出人は偽装できます。中のリンクを開く前に確かめてください。</p>
        <div className="row end">
          <button type="button" className="btn" onClick={() => { const { id } = mail; setMail(null); void run(() => api.admin.markMail(id, false)).then(refreshUnread); }}>未読に戻す</button>
          <button type="button" className="btn" onClick={() => { const { id } = mail; setMail(null); setConfirm({ title: "問い合わせを削除しますか", text: "このメールを消します。元には戻せません。", action: "削除する", run: () => api.admin.removeMail(id) }); }}>削除</button>
          <button type="button" className="btn main" autoFocus onClick={() => setMail(null)}>閉じる</button>
        </div></div></Modal>}
      {confirm && <Modal title={confirm.title} onClose={() => setConfirm(null)}><div className="stack"><p>{confirm.text}</p><div className="row end"><button type="button" className="btn" onClick={() => { const { run: task } = confirm; setConfirm(null); void run(task); }}>{confirm.action}</button><button type="button" className="btn main" autoFocus onClick={() => setConfirm(null)}>キャンセル</button></div></div></Modal>}
      {error && <Alert title="確かめてください" onClose={() => setError(null)}>{error}</Alert>}
    </Win>
  );
}

const Limit = ({ user, onSave }: { user: AdminUser; onSave: (value: number) => Promise<void> }) => {
  const [value, setValue] = useState(String(user.maxOpenRooms));
  const next = Number(value);
  const valid = value !== "" && Number.isInteger(next) && next >= 0 && next <= 50;
  return (
    <form className="row nowrap" onSubmit={(e) => { e.preventDefault(); if (valid) void onSave(next); }}>
      <input className="in num" type="number" min={0} max={50} aria-label={`${user.email} が受付できるルームの数`} value={value} onChange={(e) => setValue(e.target.value)} />
      {next !== user.maxOpenRooms && <button type="submit" className="btn" disabled={!valid}>保存</button>}
    </form>
  );
};
