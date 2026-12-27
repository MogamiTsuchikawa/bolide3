import { useEffect, useRef, useState } from "react";
import { closeWindow, receive, saveSettings, SERVER_URL, startFlow } from "../bridge.ts";
import { RoomConnection, type ConnectionState } from "../connection.ts";
import { rememberRoom, type Settings } from "../settings.ts";
import { Help } from "./Help.tsx";
import { MainWindow } from "./MainWindow.tsx";
import { UpdateDialog, useUpdate } from "./Update.tsx";
import { Wizard } from "./Wizard.tsx";

export type RoomInput = { value: string; rejected: string | null; set: (value: string, rejected?: string | null) => void; state: ConnectionState };

export const App = ({ initial }: { initial: Settings }) => {
  const [settings, setSettings] = useState(initial);
  const [screen, setScreen] = useState<"wizard" | "main" | "help">(initial.onboarded ? "main" : "wizard");
  const [tour, setTour] = useState(false);
  const [code, setCode] = useState(initial.roomId);
  const [rejected, setRejected] = useState<string | null>(null);
  const [state, setState] = useState<ConnectionState>({ status: "idle" });
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = useUpdate(running);
  const [updating, setUpdating] = useState(false);

  const patch = (changes: Partial<Settings>) => setSettings((s) => ({ ...s, ...changes }));

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const timer = setTimeout(() => void saveSettings(settings), 250);
    return () => clearTimeout(timer);
  }, [settings]);

  useEffect(() => receive("flow-stopped", () => setRunning(false)), []);

  // 配信中はコメントを流す画面がつなぐので、こちらの接続は閉じておく
  useEffect(() => {
    if (running) return;
    let named = false;
    const connection = new RoomConnection(SERVER_URL, code, {
      onState: (next) => {
        setState(next);
        if (next.status === "online" && !named) {
          named = true;
          setSettings((s) => rememberRoom({ ...s, roomId: code }, code, next.name));
        }
      },
    });
    return () => connection.close();
  }, [code, running]);

  const start = async (test: boolean) => {
    setError(null);
    try {
      // 流す画面は保存済みの設定を読むため、先に書き込む
      await saveSettings(settings);
      setRunning(true);
      await startFlow(settings.display, test);
    } catch (e) {
      setRunning(false);
      setError(typeof e === "string" ? e : "開始できませんでした。もう一度ためしてください。");
    }
  };

  const room: RoomInput = { value: code, rejected, state, set: (value, bad = null) => { setCode(value); setRejected(bad); } };

  if (screen === "wizard") return <Wizard room={room} settings={settings} onTest={() => void start(true)} onClose={closeWindow} onFinish={(showTour) => { patch({ onboarded: true }); setTour(showTour); setScreen("main"); }} />;
  return (
    <>
      {screen === "help"
        ? <Help update={update} onUpdate={() => setUpdating(true)} onBack={() => setScreen("main")} onWizard={() => setScreen("wizard")} />
        : <MainWindow newVersion={update.found?.version} onUpdate={() => setUpdating(true)} room={room} settings={settings} patch={patch} error={error} onError={setError} onStart={(test) => void start(test)} onHelp={() => setScreen("help")} tour={tour} onTour={setTour} />}
      {updating && update.found && <UpdateDialog current={update.info?.version} next={update.found} onClose={() => setUpdating(false)} />}
    </>
  );
};
