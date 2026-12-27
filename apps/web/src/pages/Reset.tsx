import { Alert, Win } from "@bolide3/ui";
import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { session } from "../api.ts";

export default function Reset() {
  const [, go] = useLocation();
  const [token] = useState(() => new URLSearchParams(location.search).get("token"));
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = await session.reset(token!, password);
    setBusy(false);
    if (result.error) setError(result.error);
    else setDone(true);
  };
  if (!token || done) return (
    <Win icon title="パスワードの再設定" className="narrow"><div className="body stack"><p>{done ? "新しいパスワードに変えました。ほかの端末ではログアウトしています。" : "リンクの期限が切れています。再設定のメールをもう一度送ってください。"}</p><div className="row end"><button type="button" className="btn main" onClick={() => go("/login")}>ログイン画面へ</button></div></div></Win>
  );
  return (
    <Win icon title="パスワードの再設定" className="narrow">
      <form className="body stack" onSubmit={submit}>
        <label className="f"><span>新しいパスワード (8文字以上)</span><input className="in" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button type="submit" className="btn main big" disabled={busy}>変更する</button>
      </form>
      {error && <Alert title="変更できません" onClose={() => setError(null)}>{error}</Alert>}
    </Win>
  );
}
