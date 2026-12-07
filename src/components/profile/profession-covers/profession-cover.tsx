"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { getProfessionCoverLabel, type ProfessionCoverSettings } from "@/types/profession-cover";
import type { IndustryTheme } from "@/lib/themes";
import { getProfessionWorkflowStages, ProfessionIllustration } from "./profession-illustrations";

export function ProfessionCover({ settings, theme }: { settings: ProfessionCoverSettings; theme: IndustryTheme }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [motionRunning, setMotionRunning] = useState(false);
  const requested = settings.mode === "animated-profession" && settings.animationEnabled;
  const accent = settings.accentColor ?? theme.colors.accent;
  const label = getProfessionCoverLabel(settings);
  const stages = getProfessionWorkflowStages(settings.profession);

  useEffect(() => {
    if (!requested) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = typeof IntersectionObserver === "undefined";
    let pageVisible = document.visibilityState === "visible";
    let animationFrame = 0;
    const sync = () => setMotionRunning(inView && pageVisible && !reducedMotion.matches);
    const scheduleSync = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(sync);
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }, { rootMargin: "48px", threshold: 0.01 });

    if (observer && containerRef.current) observer.observe(containerRef.current);
    const handleVisibility = () => {
      pageVisible = document.visibilityState === "visible";
      sync();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    if (typeof reducedMotion.addEventListener === "function") reducedMotion.addEventListener("change", scheduleSync);
    else reducedMotion.addListener(scheduleSync);
    scheduleSync();

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      if (typeof reducedMotion.removeEventListener === "function") reducedMotion.removeEventListener("change", scheduleSync);
      else reducedMotion.removeListener(scheduleSync);
      window.cancelAnimationFrame(animationFrame);
    };
  }, [requested]);

  return (
    <div ref={containerRef} className="profession-cover" data-motion={requested && motionRunning ? "running" : "paused"} role="img" aria-label={`Profession cover: ${label}. Workflow: ${stages.join(", ")}.`} style={{ "--profession-accent-color": accent } as CSSProperties}>
      <div className="profession-cover-art">
        <ProfessionIllustration profession={settings.profession} accentColor={accent} animated={requested} label={label} />
      </div>
    </div>
  );
}
