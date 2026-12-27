import { FlowScreen, type FlowHandle } from "@bolide3/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { isTestFlow, receive, send, SERVER_URL, stopFlow, type FlowStatus } from "../bridge.ts";
import { RoomConnection } from "../connection.ts";
import { flowOptions, type Settings } from "../settings.ts";
import { JoinCard } from "./JoinCard.tsx";

const TEST_COMMENTS = ["ためしに流しています", ":cracker:", "この文字は読めますか", ":star::heart::star:", "👏👏👏", "おわり"];

export const Overlay = ({ settings }: { settings: Settings }) => {
  const flow = useRef<FlowHandle>(null);
  const [height, setHeight] = useState(innerHeight);
  const [test, setTest] = useState<boolean | null>(null);
  const options = useMemo(() => flowOptions(settings, height), [settings, height]);

  useEffect(() => {
    const resize = () => setHeight(innerHeight);
    addEventListener("resize", resize);
    void isTestFlow().then(setTest);
    return () => removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    if (test === null) return;
    const status: FlowStatus = { connection: { status: "connecting" }, count: 0, paused: false, test };
    const report = () => void send("flow-status", { ...status });
    const offs = [receive("flow-hello", report), receive("flow-pause", (paused) => { status.paused = paused ?? !status.paused; report(); })];
    const show = (item: { text: string; big?: boolean; confetti?: boolean }) => {
      if (status.paused) return;
      flow.current?.push(item);
      status.count++;
      report();
    };

    if (test) {
      const timers = TEST_COMMENTS.map((text, i) => setTimeout(() => show({ text }), 400 + i * 900));
      timers.push(setTimeout(() => void stopFlow(), 900 * TEST_COMMENTS.length + settings.sec * 1000));
      return () => { timers.forEach(clearTimeout); offs.forEach((off) => off()); };
    }
    const connection = new RoomConnection(SERVER_URL, settings.roomId, {
      onState: (state) => { status.connection = state; report(); },
      onComment: (c) => show({ text: c.body.text, big: c.big, confetti: c.confetti }),
    });
    return () => { connection.close(); offs.forEach((off) => off()); };
  }, [test]);

  return (
    <FlowScreen ref={flow} options={options} className="overlay">
      {settings.showQr && settings.roomId && test === false && <JoinCard roomId={settings.roomId} />}
    </FlowScreen>
  );
};
