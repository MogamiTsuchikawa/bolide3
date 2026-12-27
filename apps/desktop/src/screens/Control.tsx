import { Lamp, Win } from "@bolide3/ui";
import { useEffect, useState } from "react";
import { hideControl, receive, send, stopFlow, type FlowStatus } from "../bridge.ts";
import { describe } from "./status.ts";

const TRAY_NAME = navigator.userAgent.includes("Windows") ? "タスクトレイ" : "メニューバー";

export const Control = () => {
  const [status, setStatus] = useState<FlowStatus>({ connection: { status: "connecting" }, count: 0, paused: false, test: false });
  useEffect(() => {
    const off = receive("flow-status", setStatus);
    void send("flow-hello", null);
    return off;
  }, []);
  const { lamp, text } = status.paused ? { lamp: "wait" as const, text: "止めています" } : status.test ? { lamp: "on" as const, text: "見本を流しています" } : describe(status.connection);
  return (
    <Win icon drag className="fill" title={status.test ? "ためしに流す" : "bolide3 配信中"} onMinimize={() => void hideControl()} onClose={() => void stopFlow()} status={<span>コメント {status.count} 件</span>}>
      <div className="body stack">
        <div role="status"><Lamp state={lamp} />{text}</div>
        <div className="row">
          <button type="button" className="btn" aria-pressed={status.paused} onClick={() => void send("flow-pause", !status.paused)}>一時停止</button>
          <button type="button" className="btn main" onClick={() => void stopFlow()}>終了</button>
        </div>
        <p className="hint">最小化しても、{TRAY_NAME}の火球のアイコンから操作できます。</p>
      </div>
    </Win>
  );
};
