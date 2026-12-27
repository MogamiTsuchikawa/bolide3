import { Alert, Win } from "@bolide3/ui";
import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { api, session } from "../api.ts";
import { LegalLinks } from "./Footer.tsx";

type Mode = "in" | "up" | "forgot";
const TITLE = { in: "bolide3 にログイン", up: "bolide3 に新規登録", forgot: "パスワードの再設定" };

export default function Login() {
  const [, go] = useLocation();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [google, setGoogle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(() => (new URLSearchParams(location.search).has("error") ? "ログインできませんでした。もう一度ためしてください。" : null));

  useEffect(() => {
    document.title = "ログイン - bolide3";
    void api.config().then((c) => setGoogle(c.google), () => {});
    void session.get().then((me) => { if (me) go("/rooms", { replace: true }); });
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error: failed } = await (mode === "in" ? session.signIn(email, password) : mode === "up" ? session.signUp(email, password) : session.forgot(email));
    setBusy(false);
    if (failed) return setError(failed);
    if (mode === "in") return go("/rooms");
    setSent(mode === "up" ? `${email} に確認メールを送りました。中のボタンを押すと、登録が終わります。` : `${email} が登録されていれば、再設定のメールが届きます。`);
  };
  const withGoogle = async () => {
    setBusy(true);
    const { data, error: failed } = await session.google();
    if (data?.url) return location.assign(data.url);
    setBusy(false);
    setError(failed ?? "Googleでログインできませんでした。");
  };

  if (sent) return (
    <Win icon title="メールを確かめてください" className="narrow"><div className="body stack"><p>{sent}</p><p>届かないときは、迷惑メールのフォルダーも見てください。</p><div className="row end"><button type="button" className="btn main" onClick={() => { setSent(null); setMode("in"); }}>ログインに戻る</button></div></div></Win>
  );
  return (
    <Win icon title={TITLE[mode]} className="narrow" onClose={() => go("/")}>
      <form className="body stack" onSubmit={submit}>
        {mode === "forgot" ? <p>登録したメールアドレスに、再設定のためのメールを送ります。</p> : <p>ログインするとルームを作れます。コメントを送るだけならログインはいりません。</p>}
        {google && mode !== "forgot" && <><button type="button" className="btn big" disabled={busy} onClick={withGoogle}>Googleでログイン</button><hr /></>}
        <label className="f"><span>メールアドレス</span><input className="in" type="email" name="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {mode !== "forgot" && <label className="f"><span>パスワード{mode === "up" && " (8文字以上)"}</span><input className="in" type="password" name="password" autoComplete={mode === "up" ? "new-password" : "current-password"} minLength={mode === "up" ? 8 : undefined} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
        <button type="submit" className="btn main big" disabled={busy}>{mode === "in" ? "ログイン" : mode === "up" ? "登録する" : "メールを送る"}</button>
        <div className="row">
          {mode !== "in" && <button type="button" className="btn" onClick={() => setMode("in")}>ログインに戻る</button>}
          {mode === "in" && <><button type="button" className="btn" onClick={() => setMode("up")}>新規登録</button><button type="button" className="btn" onClick={() => setMode("forgot")}>パスワードを忘れた</button></>}
        </div>
        {mode !== "forgot" && <LegalLinks>登録すると、次の内容に同意したことになります。</LegalLinks>}
      </form>
      {error && <Alert title="確かめてください" onClose={() => setError(null)}>{error}</Alert>}
    </Win>
  );
}
