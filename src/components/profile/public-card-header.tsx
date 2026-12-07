"use client";

import { ChevronDown, Moon, Settings2, Share2, Sun } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EDITOR_SECTIONS } from "@/components/owner/owner-types";
import type { AppearanceMode } from "@/types/profile";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";

export function PublicCardHeader({ isOwner, slug, title, appearanceMode = "light", onAppearanceChange }: { isOwner: boolean; slug: string; title: string; appearanceMode?: AppearanceMode; onAppearanceChange: (mode: AppearanceMode) => void }) {
  const router = useRouter();
  const [manageOpen, setManageOpen] = useState(false);
  const [headerMessage, setHeaderMessage] = useState("");
  const [appearanceSaving, setAppearanceSaving] = useState(false);
  const currentAppearance = appearanceMode;
  const nextAppearance = currentAppearance === "dark" ? "light" : "dark";
  const manageRef = useRef<HTMLDivElement>(null);
  const manageButtonRef = useRef<HTMLButtonElement>(null);
  const manageHref = (section: string) => `/my-card?section=${encodeURIComponent(section)}`;

  useEffect(() => {
    if (!manageOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!manageRef.current?.contains(event.target as Node)) setManageOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setManageOpen(false);
        manageButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [manageOpen]);

  async function toggleAppearance() {
    if (isOwner && appearanceSaving) return;
    if (isOwner) setAppearanceSaving(true);
    setHeaderMessage("");
    try {
      if (isOwner) {
        const response = await fetch("/api/owner/profile", { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ appearanceMode: nextAppearance }), });
        const body = await response.json().catch(() => null) as { success?: boolean; appearanceMode?: AppearanceMode; error?: string } | null;
        if (!response.ok || !body?.success || body.appearanceMode !== nextAppearance) throw new Error(body?.error || "Unable to save appearance.");
        onAppearanceChange(body.appearanceMode);
        setHeaderMessage(`${body.appearanceMode === "dark" ? "Dark" : "Light"} appearance saved.`);
        router.refresh();
      } else {
        onAppearanceChange(nextAppearance);
        setHeaderMessage(`${nextAppearance === "dark" ? "Dark" : "Light"} appearance selected for this browser.`);
      }
    } catch {
      setHeaderMessage("Unable to save appearance. Try again.");
    } finally {
      if (isOwner) setAppearanceSaving(false);
    }
  }

  async function shareCard() {
    const url = `${window.location.origin}/card/${encodeURIComponent(slug)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${title} | Tapbayan Cards`, url });
        setHeaderMessage("Share sheet opened.");
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }

    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url);
      setHeaderMessage("Public profile link copied.");
    } catch {
      setHeaderMessage("Unable to share this profile from this browser.");
    }
  }

  const manageSections = EDITOR_SECTIONS;

  return (
    <header className="public-profile-header">
      <div className="public-profile-header-inner">
        <button type="button" onClick={() => void shareCard()} className="profile-header-action profile-share-action" aria-label="Share this digital business card">
          <Share2 aria-hidden="true" size={17} /><span>Share</span>
        </button>
        <Link href="/" className="public-profile-brand" aria-label="Tapbayan Cards home">
          <TapbayanLogo className="h-11 w-[58px]" appearance={appearanceMode} alt="Tapbayan Cards" priority />
        </Link>
        <div className="public-profile-header-actions">
          <button type="button" onClick={() => void toggleAppearance()} disabled={appearanceSaving} aria-pressed={currentAppearance === "dark"} aria-label={`Switch to ${nextAppearance} appearance`} className="profile-header-action profile-appearance-action" title={`Switch to ${nextAppearance} appearance`}>
            {currentAppearance === "dark" ? <Sun aria-hidden="true" size={16} /> : <Moon aria-hidden="true" size={16} />}
            <span>{nextAppearance === "dark" ? "Dark" : "Light"}</span>
          </button>
          {isOwner ? (
            <div className="profile-manage-disclosure" ref={manageRef}>
              <button ref={manageButtonRef} type="button" aria-expanded={manageOpen} aria-controls="profile-manage-links" onClick={() => setManageOpen((open) => !open)} className="profile-header-action profile-manage-action">
                <Settings2 aria-hidden="true" size={17} /><span>Manage</span><ChevronDown aria-hidden="true" size={14} />
              </button>
              <nav id="profile-manage-links" hidden={!manageOpen} className="profile-manage-links" aria-label="Manage card sections">
                {manageSections.map((section) => (
                  <Link key={section.id} href={manageHref(section.id)} onClick={() => setManageOpen(false)}>{section.label}</Link>
                ))}
              </nav>
            </div>
          ) : null}
        </div>
      </div>
      <span className="sr-only" role="status" aria-live="polite">{headerMessage}</span>
    </header>
  );
}
