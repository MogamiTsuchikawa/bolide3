import "@bolide3/ui/win98.css";
import "./app.css";
import { installStamps } from "@bolide3/ui";
import { createRoot } from "react-dom/client";
import { loadSettings, windowLabel } from "./bridge.ts";
import { App } from "./screens/App.tsx";
import { Control } from "./screens/Control.tsx";
import { Overlay } from "./screens/Overlay.tsx";

installStamps();
document.documentElement.dataset.window = windowLabel;
const settings = await loadSettings();
createRoot(document.getElementById("root")!).render(
  windowLabel === "overlay" ? <Overlay settings={settings} /> : windowLabel === "control" ? <Control /> : <App initial={settings} />,
);
