import { ROOM_ID_LENGTH } from "@bolide3/shared";
import { CodeInput, Win } from "@bolide3/ui";
import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { api, ApiFailure, errorText } from "../api.ts";
import { Footer } from "./Footer.tsx";

const HINT = "大文字と小文字は区別します。";

export const JoinForm = ({ autoFocus, notice = HINT }: { autoFocus?: boolean; notice?: string }) => {
  const [, go] = useLocation();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState(notice);
  const [busy, setBusy] = useState(false);
  const join = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.room(code);
      go(`/${code}`);
    } catch (e) {
      setMessage(e instanceof ApiFailure && e.code === "not_found" ? "このIDのルームは見つかりません。大文字と小文字も確かめてください。" : errorText(e));
      setBusy(false);
    }
  };
  return (
    <form className="stack" onSubmit={join}>
      <CodeInput autoFocus={autoFocus} value={code} onChange={(value, rejected) => { setCode(value); setMessage(rejected ? `「${rejected}」はIDに使われない文字です。似た文字を確かめてください。` : HINT); }} />
      <p role="status">{message}</p>
      <button type="submit" className="btn main big" disabled={busy || code.length < ROOM_ID_LENGTH}>参加する</button>
    </form>
  );
};

export const NotFound = () => (
  <>
    <Win icon title="ページが見つかりません" className="narrow"><div className="body stack">
      <p>ルームに参加するときは、会場の画面に出ている6文字のIDを入れてください。</p>
      <JoinForm autoFocus notice="IDを確かめて入れ直してください。" />
    </div></Win>
    <Footer />
  </>
);
