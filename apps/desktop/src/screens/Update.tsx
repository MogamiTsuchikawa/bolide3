import { Modal, WarningIcon } from "@bolide3/ui";
import { useEffect, useRef, useState } from "react";
import { appInfo, checkUpdate, installUpdate, openWeb, type AppInfo, type NewVersion } from "../bridge.ts";
import { isCheckDue } from "../settings.ts";

const HOUR = 3_600_000;
const messageOf = (error: unknown) => (typeof error === "string" ? error : "更新できませんでした。今の版はそのまま使えます。");

export type UpdateCheck = { info: AppInfo | null; found: NewVersion | null; checking: boolean; result: string | null; check: () => void };

/** 起動時と、開いたままなら1日ごとに新しい版を調べる。配信中は調べない */
export const useUpdate = (running: boolean): UpdateCheck => {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [found, setFound] = useState<NewVersion | null>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const checkedAt = useRef<number | null>(null);

  const find = async () => {
    checkedAt.current = Date.now();
    const next = await checkUpdate();
    setFound(next);
    return next;
  };

  useEffect(() => void appInfo().then(setInfo), []);
  useEffect(() => {
    if (running) return;
    // 自動の確認の失敗は、使う人の邪魔をしないよう画面に出さない
    const tick = () => { if (isCheckDue(checkedAt.current, Date.now())) find().catch(() => {}); };
    tick();
    const timer = setInterval(tick, HOUR);
    return () => clearInterval(timer);
  }, [running]);

  const check = async () => {
    setChecking(true);
    setResult(null);
    try {
      if (!await find()) setResult("最新の版です。");
    } catch (error) {
      setResult(messageOf(error));
    } finally {
      setChecking(false);
    }
  };
  return { info, found, checking, result, check: () => void check() };
};

export const UpdateHelp = ({ update: { info, found, checking, result, check }, onUpdate }: { update: UpdateCheck; onUpdate: () => void }) => (
  <>
    <p>今の版は {info?.version} です。</p>
    {info && !info.updatable ? <p>このアプリは自分でビルドした版なので、自動では更新されません。</p> : found ? (
      <><p>新しい版 {found.version} があります。</p><button type="button" className="btn main" onClick={onUpdate}>更新の内容を見る</button></>
    ) : (
      <><p>新しい版があると、メイン画面の下に表示します。発表中に更新が始まることはありません。</p>
        <button type="button" className="btn" disabled={checking} onClick={check}>更新を確認</button>
        <p role="status" style={{ marginTop: 10 }}>{checking ? "確認しています。" : result}</p></>
    )}
  </>
);

export const UpdateDialog = ({ current, next, onClose }: { current: string | undefined; next: NewVersion; onClose: () => void }) => {
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const install = async () => {
    setError(null);
    setPercent(0);
    try {
      await installUpdate(setPercent);
    } catch (e) {
      setError(messageOf(e));
      setPercent(null);
    }
  };

  if (percent !== null) return (
    <Modal title="bolide3 の更新">
      <div className="stack">
        <p role="status">{percent < 100 ? "ダウンロードしています。" : "新しい版に入れ替えています。"}</p>
        <progress max={100} value={percent} aria-label="ダウンロードの進み具合" />
        <p>終わると、自動で起動し直します。</p>
      </div>
    </Modal>
  );
  return (
    <Modal title="bolide3 の更新" onClose={onClose}>
      <div className="stack">
        {error ? <div className="msg" role="alert"><WarningIcon /><p>{error}</p></div> : (
          <><p>新しい版 {next.version} があります。今の版は {current} です。</p>
            {next.notes && <div className="in notes" tabIndex={0} role="region" aria-label="変わったところ">{next.notes}</div>}
            <p>設定はそのまま残ります。</p></>
        )}
        <div className="row end">
          {error && <button type="button" className="btn" onClick={() => openWeb("/")}>Webから入手する</button>}
          <button type="button" className="btn" onClick={onClose}>あとで</button>
          <button type="button" className="btn main" autoFocus onClick={() => void install()}>{error ? "もう一度ためす" : "更新して再起動"}</button>
        </div>
      </div>
    </Modal>
  );
};
