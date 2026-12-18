"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { GamingIdEntry } from "@/types/profile-sections";
import { copyGamingUid, GAMING_UID_COPIED_MESSAGE } from "@/components/profile/gaming-id-copy";

type CopyState = { status: "idle" } | { status: "copied" } | { status: "error"; message: string };

function GamingIdRow({ entry }: { entry: GamingIdEntry }) {
  const [state, setState] = useState<CopyState>({ status: "idle" });
  const uidRef = useRef<HTMLSpanElement>(null);
  const resetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function handleCopy() {
    window.clearTimeout(resetTimer.current);
    const result = await copyGamingUid(entry.uid);
    if (result.success) {
      setState({ status: "copied" });
      resetTimer.current = window.setTimeout(() => setState({ status: "idle" }), 2000);
      return;
    }
    setState({ status: "error", message: result.message });
    // Select the UID so the visitor can copy it with the system menu instead.
    const node = uidRef.current;
    const selection = typeof window !== "undefined" ? window.getSelection() : null;
    if (node && selection) {
      const range = document.createRange();
      range.selectNodeContents(node);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  const copied = state.status === "copied";
  return <li className="profile-gaming-row">
    <div className="profile-gaming-copy">
      <h3>{entry.game}</h3>
      {entry.username.trim() ? <p className="profile-gaming-username" translate="no">{entry.username}</p> : null}
      <p className="profile-gaming-uid">
        <span className="profile-gaming-uid-label" aria-hidden="true">UID</span>
        <span className="sr-only">UID: </span>
        <span className="profile-gaming-uid-value" translate="no" ref={uidRef}>{entry.uid}</span>
      </p>
      {state.status === "error" ? <p className="profile-gaming-error" aria-hidden="true">{state.message}</p> : null}
      <span className="sr-only" role="status" aria-live="polite">{copied ? GAMING_UID_COPIED_MESSAGE : state.status === "error" ? state.message : ""}</span>
    </div>
    <button type="button" className={`profile-gaming-copy-button${copied ? " is-copied" : ""}`} onClick={() => void handleCopy()} aria-label={copied ? `${entry.game} UID copied` : `Copy ${entry.game} UID`}>
      {copied ? <Check key="copied" className="icon-swap" aria-hidden="true" size={15} /> : <Copy key="copy" aria-hidden="true" size={15} />}
      <span>{copied ? "Copied" : "Copy UID"}</span>
    </button>
  </li>;
}

export function GamingIdsList({ entries }: { entries: GamingIdEntry[] }) {
  return <ul className="profile-gaming-list">
    {entries.map((entry) => <GamingIdRow entry={entry} key={entry.id} />)}
  </ul>;
}
