"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function SectionReveal({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      container.dataset.editorialReveal = "enter";
      observer.unobserve(container);
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return <div ref={containerRef} className="profile-section-reveal" data-editorial-reveal="idle">{children}</div>;
}
