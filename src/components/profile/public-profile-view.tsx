"use client";

import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { PublicCardHeader } from "@/components/profile/public-card-header";
import type { AppearanceMode } from "@/types/profile";

function visitorPreferenceKey(slug: string): string {
  return `tapbayan:profile-appearance:${slug}`;
}

const VISITOR_APPEARANCE_EVENT = "tapbayan-profile-appearance-change";
const visitorAppearanceMemory = new Map<string, AppearanceMode>();

function useVisitorAppearance(slug: string, fallback: AppearanceMode): AppearanceMode {
  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener("storage", onChange);
    window.addEventListener(VISITOR_APPEARANCE_EVENT, onChange);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener(VISITOR_APPEARANCE_EVENT, onChange);
    };
  }, []);
  const getSnapshot = useCallback((): AppearanceMode => {
    try {
      const saved = window.localStorage.getItem(visitorPreferenceKey(slug));
      if (saved === "light" || saved === "dark") return saved;
      return visitorAppearanceMemory.get(visitorPreferenceKey(slug)) ?? fallback;
    } catch {
      return visitorAppearanceMemory.get(visitorPreferenceKey(slug)) ?? fallback;
    }
  }, [fallback, slug]);
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function PublicProfileView({
  children,
  isOwner,
  slug,
  title,
  appearanceMode,
}: {
  children: ReactNode;
  isOwner: boolean;
  slug: string;
  title: string;
  appearanceMode: AppearanceMode;
}) {
  const [ownerMode, setOwnerMode] = useState<AppearanceMode>(appearanceMode);
  const visitorMode = useVisitorAppearance(slug, appearanceMode);
  const mode = isOwner ? ownerMode : visitorMode;

  function updateAppearance(nextMode: AppearanceMode) {
    if (isOwner) {
      setOwnerMode(nextMode);
      return;
    }
    visitorAppearanceMemory.set(visitorPreferenceKey(slug), nextMode);
    try { window.localStorage.setItem(visitorPreferenceKey(slug), nextMode); } catch { /* Keep the current tab preference in memory. */ }
    window.dispatchEvent(new Event(VISITOR_APPEARANCE_EVENT));
  }

  return (
    <main className={`public-profile-page public-profile-page--${mode} min-h-dvh`} data-appearance={mode}>
      <PublicCardHeader isOwner={isOwner} slug={slug} title={title} appearanceMode={mode} onAppearanceChange={updateAppearance} />
      {children}
    </main>
  );
}
