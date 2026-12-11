"use client";

import { Globe } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok, FaYoutube } from "react-icons/fa6";
import { SiDiscord, SiSpotify, SiTelegram, SiThreads, SiViber, SiWhatsapp, SiX } from "react-icons/si";
import type { IconType } from "react-icons";
import { isWebSocialUrl, type SocialPlatform } from "@/types/social";
import { didSocialPointerSwipe, normalizeSocialMarqueeScrollOffset } from "@/lib/social-marquee";

const socialMeta: Record<SocialPlatform, { label: string; Icon: IconType | typeof Globe }> = {
  facebook: { label: "Facebook", Icon: FaFacebookF },
  instagram: { label: "Instagram", Icon: FaInstagram },
  tiktok: { label: "TikTok", Icon: FaTiktok },
  linkedin: { label: "LinkedIn", Icon: FaLinkedinIn },
  youtube: { label: "YouTube", Icon: FaYoutube },
  website: { label: "Website", Icon: Globe },
  discord: { label: "Discord", Icon: SiDiscord },
  whatsapp: { label: "WhatsApp", Icon: SiWhatsapp },
  viber: { label: "Viber", Icon: SiViber },
  threads: { label: "Threads", Icon: SiThreads },
  x: { label: "X (Twitter)", Icon: SiX },
  telegram: { label: "Telegram", Icon: SiTelegram },
  spotify: { label: "Spotify", Icon: SiSpotify },
};

export type SocialMarqueeLink = { platform: SocialPlatform; url: string };

export function SocialMarquee({ links, profileName }: { links: SocialMarqueeLink[]; profileName: string }) {
  const [pausedByTouch, setPausedByTouch] = useState(false);
  const [canAnimate, setCanAnimate] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClickUntil = useRef(0);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    const group = groupRef.current;
    if (!viewport || !group || typeof ResizeObserver === "undefined") return;
    const updateOverflow = () => setCanAnimate(group.scrollWidth > viewport.clientWidth + 2);
    updateOverflow();
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(viewport);
    observer.observe(group);
    return () => observer.disconnect();
  }, [links.length]);

  useEffect(() => () => { if (resumeTimer.current) clearTimeout(resumeTimer.current); }, []);
  if (!links.length) return null;

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    pointerStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    setPausedByTouch(true);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = pointerStart.current;
    if (!start || start.id !== event.pointerId || start.moved) return;
    start.moved = didSocialPointerSwipe(start.x, start.y, event.clientX, event.clientY);
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const start = pointerStart.current;
    if (!start || start.id !== event.pointerId) return;
    if (start.moved) {
      suppressClickUntil.current = performance.now() + 700;
      const viewport = viewportRef.current;
      const group = groupRef.current;
      if (canAnimate && viewport && group && group.scrollWidth > viewport.clientWidth) {
        viewport.scrollLeft = normalizeSocialMarqueeScrollOffset(viewport.scrollLeft, group.scrollWidth);
      }
    }
    pointerStart.current = null;
    resumeTimer.current = setTimeout(() => setPausedByTouch(false), 800);
  }

  function preventSwipeClick(event: MouseEvent<HTMLDivElement>) {
    if (performance.now() > suppressClickUntil.current) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.currentTarget.scrollBy({ left: (event.key === "ArrowRight" ? 1 : -1) * Math.max(160, event.currentTarget.clientWidth * 0.6), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  const cards = (clone = false): ReactNode => links.map((social, index) => {
    const { label, Icon } = socialMeta[social.platform];
    return (
      <a key={`${social.platform}-${index}`} href={social.url} {...(isWebSocialUrl(social.url) ? { target: "_blank", rel: "noopener noreferrer" } : {})} aria-label={`Open ${label} for ${profileName}`} tabIndex={clone ? -1 : 0} className="profile-social-link">
        <span className={`profile-social-mark profile-social-mark--${social.platform}`}><Icon aria-hidden="true" size={19} /></span>
        <span className="profile-social-label">{label}</span>
      </a>
    );
  });

  return (
    <div ref={viewportRef} role="region" aria-label={`Social links for ${profileName}. Swipe or use left and right arrow keys to browse.`} tabIndex={0} onKeyDown={handleKeyDown} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerEnd} onPointerCancel={handlePointerEnd} onClickCapture={preventSwipeClick} className={`profile-social-marquee${canAnimate ? " is-animated" : " is-static"}${pausedByTouch ? " is-touch-paused" : ""}`} style={{ "--social-marquee-duration": `${Math.max(34, links.length * 7)}s` } as CSSProperties}>
      <div className="profile-social-marquee-track">
        <div className="profile-social-marquee-group" ref={groupRef}>{cards()}</div>
        {canAnimate ? <div className="profile-social-marquee-group" aria-hidden="true" inert>{cards(true)}</div> : null}
      </div>
    </div>
  );
}
