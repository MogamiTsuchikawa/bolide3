import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import { load } from "@tauri-apps/plugin-store";
import type { ConnectionState } from "./connection.ts";
import { parseSettings, type Settings } from "./settings.ts";

export const SERVER_URL: string =
  import.meta.env.VITE_SERVER_URL ?? (import.meta.env.DEV ? "http://localhost:5193" : "https://bolide3.mogami.dev");

export type Display = { index: number; name: string; width: number; height: number; x: number; y: number; scale: number; primary: boolean };
export type FlowStatus = { connection: ConnectionState; count: number; paused: boolean; test: boolean };
type Events = { "flow-status": FlowStatus; "flow-hello": null; /** null は今と逆にする */
  "flow-pause": boolean | null; "flow-stopped": null };

// ブラウザーで画面だけを開いたとき (?w=control など) は、保存先を localStorage に置き換える
const native = isTauri();
const params = new URLSearchParams(location.search);
export const windowLabel = native ? getCurrentWindow().label : (params.get("w") ?? "main");

const FILE = "settings.json";
export const loadSettings = async (): Promise<Settings> => {
  if (!native) return parseSettings(JSON.parse(localStorage.getItem(FILE) ?? "{}"));
  const store = await load(FILE, { autoSave: false, defaults: {} });
  return parseSettings(await store.get("settings"));
};
export const saveSettings = async (settings: Settings) => {
  if (!native) return localStorage.setItem(FILE, JSON.stringify(settings));
  const store = await load(FILE, { autoSave: false, defaults: {} });
  await store.set("settings", settings);
  await store.save();
};

export const listDisplays = async (): Promise<Display[]> =>
  native ? invoke("list_displays") : [
    { index: 0, name: "Display 1", width: 1920, height: 1080, x: 0, y: 0, scale: 1, primary: true },
    { index: 1, name: "Display 2", width: 1280, height: 720, x: 1920, y: 0, scale: 1, primary: false },
  ];
export const startFlow = async (display: number | null, test: boolean) => { if (native) await invoke("start_flow", { display, test }); };
export const stopFlow = async () => { if (native) await invoke("stop_flow"); };
export const hideControl = async () => { if (native) await invoke("hide_control"); };
export const isTestFlow = async (): Promise<boolean> => (native ? invoke("is_test_flow") : params.has("test"));

export const send = async <K extends keyof Events>(name: K, payload: Events[K]) => { if (native) await emit(name, payload); };
export const receive = <K extends keyof Events>(name: K, handler: (payload: Events[K]) => void): (() => void) => {
  if (!native) return () => {};
  const off = listen<Events[K]>(name, (e) => handler(e.payload));
  return () => { void off.then((f) => f()); };
};

export const minimize = () => { if (native) void getCurrentWindow().minimize(); };
export const closeWindow = () => { if (native) void getCurrentWindow().close(); };
export const openWeb = (path = "/") => { const url = new URL(path, SERVER_URL).href; if (native) void openUrl(url); else window.open(url); };
