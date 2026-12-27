import "@bolide3/ui/win98.css";
import "./app.css";
import { isRoomId } from "@bolide3/shared";
import { installStamps } from "@bolide3/ui";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Route, Switch } from "wouter";
import { legal } from "../site.config.ts";
import { useAnalytics } from "./analytics.ts";
import { NotFound } from "./pages/Join.tsx";
import { Post } from "./pages/Post.tsx";

// 参加者の画面を軽くするため、投稿に使わない画面は開いたときに読み込む
const Home = lazy(() => import("./pages/Home.tsx"));
const Terms = lazy(() => import("./pages/Legal.tsx").then((m) => ({ default: m.Terms })));
const Privacy = lazy(() => import("./pages/Legal.tsx").then((m) => ({ default: m.Privacy })));
const Login = lazy(() => import("./pages/Login.tsx"));
const Reset = lazy(() => import("./pages/Reset.tsx"));
const Rooms = lazy(() => import("./pages/Rooms.tsx"));
const RoomSettings = lazy(() => import("./pages/RoomSettings.tsx"));
const Admin = lazy(() => import("./pages/Admin.tsx"));

const Analytics = () => { useAnalytics(); return null; };

installStamps();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Analytics />
    <Suspense>
      <Switch>
        <Route path="/"><Home /></Route>
        {legal.terms === "/terms" && <Route path="/terms"><Terms /></Route>}
        {legal.privacy === "/privacy" && <Route path="/privacy"><Privacy /></Route>}
        <Route path="/login"><Login /></Route>
        <Route path="/reset"><Reset /></Route>
        <Route path="/rooms"><Rooms /></Route>
        <Route path="/rooms/:id">{({ id }) => <RoomSettings id={id} />}</Route>
        <Route path="/admin"><Admin /></Route>
        <Route path="/:code">{({ code }) => (isRoomId(code) ? <Post key={code} code={code} /> : <NotFound />)}</Route>
        <Route><NotFound /></Route>
      </Switch>
    </Suspense>
  </StrictMode>,
);
