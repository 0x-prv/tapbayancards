"use client";
import { Check, Copy, Download, Gift, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PublicChristmasAccount, PublicChristmasMode } from "@/types/christmas";

const SEEN_EVENT = "tapbayan-christmas-welcome-change";
const seenMemory = new Set<string>();

function seenKey(slug: string): string {
  return `tapbayan:christmas-welcome-seen:${slug}`;
}

/**
 * Whether this visitor already opened the profile from the welcome page in this
 * browser tab. The server always renders the welcome page; a visitor who comes
 * back to the profile from a section page goes straight to the profile.
 */
function useWelcomeSeen(slug: string): [boolean, (seen: boolean) => void] {
  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener(SEEN_EVENT, onChange);
    return () => window.removeEventListener(SEEN_EVENT, onChange);
  }, []);
  const getSnapshot = useCallback(() => {
    if (seenMemory.has(seenKey(slug))) return true;
    try {
      return window.sessionStorage.getItem(seenKey(slug)) === "1";
    } catch {
      return false;
    }
  }, [slug]);
  const seen = useSyncExternalStore(subscribe, getSnapshot, () => false);
  const setSeen = useCallback((next: boolean) => {
    if (next) seenMemory.add(seenKey(slug));
    else seenMemory.delete(seenKey(slug));
    try {
      if (next) window.sessionStorage.setItem(seenKey(slug), "1");
      else window.sessionStorage.removeItem(seenKey(slug));
    } catch {
      /* Private mode: the in-memory flag covers this tab. */
    }
    window.dispatchEvent(new Event(SEEN_EVENT));
  }, [slug]);
  return [seen, setSeen];
}

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const field = document.createElement("textarea");
      field.value = value;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      return copied;
    } catch {
      return false;
    }
  }
}

// Fixed positions so the server and the browser draw the same snowfall.
const SNOWFLAKES = Array.from({ length: 14 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  delay: (index * 7) % 11,
  duration: 9 + (index * 5) % 8,
  size: 3 + (index * 3) % 5,
}));

const BULB_COLORS = ["red", "gold", "green", "blue", "warm"] as const;
const BULB_COUNT = 17;
// One string of bulbs on each side. Real string lights do not pulse together: each bulb uses one of a few blink
// patterns, with its own speed and start, so the strings flicker unevenly.
const SIDE_BULBS = Array.from({ length: BULB_COUNT }, (_, index) => ({
  top: 2 + index * (96 / (BULB_COUNT - 1)),
  left: index % 2 === 0 ? 30 : 70,
  color: BULB_COLORS[index % BULB_COLORS.length],
  pattern: (index * 7 + 3) % 4,
  delay: ((index * 1.37) % 3.9).toFixed(2),
  duration: (2.8 + ((index * 0.83) % 2.9)).toFixed(2),
}));
const WIRE_PATH = SIDE_BULBS.reduce((path, bulb, index) => {
  if (index === 0) return `M ${bulb.left} 0 L ${bulb.left} ${bulb.top}`;
  const previous = SIDE_BULBS[index - 1];
  const middle = (previous.top + bulb.top) / 2;
  return `${path} Q ${(previous.left + bulb.left) / 2} ${middle + 2.2} ${bulb.left} ${bulb.top}`;
}, "") + " L 50 100";

function LightString({ side }: { side: "left" | "right" }) {
  return <div className={`christmas-lights christmas-lights--${side}`} aria-hidden="true">
    <svg className="christmas-lights-wire" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
      <path d={WIRE_PATH} vectorEffect="non-scaling-stroke" />
    </svg>
    {SIDE_BULBS.map((bulb, index) => <span
      key={index}
      className={`christmas-bulb christmas-bulb--${bulb.color}`}
      style={{ top: `${bulb.top}%`, left: `${bulb.left}%` }}
    >
      <span className={`christmas-bulb-lit christmas-blink-${bulb.pattern}`} style={{ animationDelay: `-${bulb.delay}s`, animationDuration: `${bulb.duration}s` }} />
    </span>)}
  </div>;
}

function GiftAccountCard({ account }: { account: PublicChristmasAccount }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  async function copy() {
    const copied = await copyText(account.copyValue);
    setState(copied ? "copied" : "failed");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2200);
  }
  return <li className={`christmas-account christmas-account--${account.type}`}>
    <div className="christmas-account-copy">
      <span className="christmas-account-label">{account.label}</span>
      <span className="christmas-account-number">{account.displayNumber}</span>
      {account.accountName ? <span className="christmas-account-name">{account.accountName}</span> : null}
    </div>
    <button type="button" className={`christmas-copy${state === "copied" ? " is-copied" : ""}`} onClick={() => void copy()} aria-label={`Copy ${account.label} number ${account.displayNumber}`}>
      {state === "copied" ? <Check aria-hidden="true" size={17} /> : <Copy aria-hidden="true" size={17} />}
      <span>{state === "copied" ? "Copied" : "Copy"}</span>
    </button>
    <span className="sr-only" role="status" aria-live="polite">{state === "copied" ? `${account.label} number copied` : state === "failed" ? "Could not copy. Press and hold the number to copy it." : ""}</span>
  </li>;
}

export function ChristmasWelcome({ slug, welcome, profileImageUrl }: { slug: string; welcome: PublicChristmasMode; profileImageUrl?: string | null }) {
  const [seen, setSeen] = useWelcomeSeen(slug);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const reopened = useRef(false);
  const open = !seen;

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSeen(true);
    };
    window.addEventListener("keydown", onKey);
    if (reopened.current) headingRef.current?.focus();
    return () => {
      root.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, setSeen]);

  const hasGifts = welcome.accounts.length > 0 || welcome.qrCodes.length > 0;

  if (!open) {
    return <button type="button" className="christmas-reopen" onClick={() => { reopened.current = true; setSeen(false); }}>
      <Gift aria-hidden="true" size={18} />
      <span>Open Christmas greeting</span>
    </button>;
  }

  return <div className="christmas-welcome" role="dialog" aria-modal="true" aria-labelledby="christmas-welcome-title">
    <div className="christmas-snow" aria-hidden="true">
      {SNOWFLAKES.map((flake, index) => <span key={index} style={{ left: `${flake.left}%`, width: flake.size, height: flake.size, animationDelay: `-${flake.delay}s`, animationDuration: `${flake.duration}s` }} />)}
    </div>
    <LightString side="left" />
    <LightString side="right" />
    <div className="christmas-welcome-inner">
      <header className="christmas-welcome-header">
        <p className="christmas-welcome-eyebrow"><Sparkles aria-hidden="true" size={13} /> Maligayang Pasko</p>
        <h2 id="christmas-welcome-title" ref={headingRef} tabIndex={-1}>{welcome.greeting}</h2>
        {welcome.displayName ? <p className="christmas-welcome-from">
          {profileImageUrl ? <img className="christmas-welcome-photo" src={profileImageUrl} alt="" /> : null}
          <span>from {welcome.displayName}</span>
        </p> : null}
      </header>


      {welcome.message ? <section className="christmas-welcome-note" aria-label="Note">
        <p>{welcome.message}</p>
      </section> : null}

      {hasGifts ? <section className="christmas-gifts" aria-labelledby="christmas-gifts-title">
        <h3 id="christmas-gifts-title"><Gift aria-hidden="true" size={17} /> Send a gift</h3>
        {welcome.accounts.length ? <ul className="christmas-accounts">
          {welcome.accounts.map((account) => <GiftAccountCard key={account.id} account={account} />)}
        </ul> : null}
        {welcome.qrCodes.length ? <ul className="christmas-qr-list">
          {welcome.qrCodes.map((qr) => <li key={qr.method} className="christmas-qr">
            <span className="christmas-account-label">{qr.label}</span>
            <img src={qr.imageUrl} alt={`${qr.label} QR code`} loading="lazy" />
            <a className="christmas-qr-save" href={qr.imageUrl} download={`${qr.method}-qr`}>
              <Download aria-hidden="true" size={15} />
              Save QR
            </a>
          </li>)}
        </ul> : null}
        <p className="christmas-gifts-warning">Check the name and number in your app before you send.</p>
      </section> : null}

      <button type="button" className="christmas-continue" onClick={() => setSeen(true)}>
        View my profile
      </button>
    </div>
  </div>;
}
