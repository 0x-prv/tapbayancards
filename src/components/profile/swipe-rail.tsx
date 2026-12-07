"use client";
export function SwipeRail({ label, className = "", children }: any) {
    function handleKeyDown(event: any) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        event.currentTarget.scrollBy({ left: (event.key === "ArrowRight" ? 1 : -1) * Math.max(180, event.currentTarget.clientWidth * 0.75), behavior: reducedMotion ? "auto" : "smooth" });
    }
    return <div role="region" aria-label={label} tabIndex={0} onKeyDown={handleKeyDown} className={`profile-swipe-rail ${className}`}>
      {children}
    </div>;
}
