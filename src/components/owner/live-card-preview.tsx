"use client";
/* Temporary blob previews are browser-local until Phase 4 adds R2-backed image URLs. */
/* eslint-disable @next/next/no-img-element */

import { CalendarDays, Download, Globe, Mail, MessageCircle, Phone, Scissors } from "lucide-react";
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok, FaYoutube } from "react-icons/fa6";
import { SiDiscord, SiSpotify, SiTelegram, SiThreads, SiViber, SiWhatsapp, SiX } from "react-icons/si";
import type { IconType } from "react-icons";
import { getIndustryTheme, getThemeVariables } from "@/lib/themes";
import type { ProfileDraft } from "@/components/owner/owner-types";
import { SOCIAL_PLATFORMS, SOCIAL_PLATFORM_META, type SocialPlatform } from "@/types/social";

// Labels come from the platform registry so the two never drift apart.
const socialLabels: Record<SocialPlatform, string> = Object.fromEntries(
  SOCIAL_PLATFORMS.map((platform) => [platform, SOCIAL_PLATFORM_META[platform].label]),
) as Record<SocialPlatform, string>;
const socialIcons: Record<SocialPlatform, IconType> = { facebook: FaFacebookF, instagram: FaInstagram, tiktok: FaTiktok, linkedin: FaLinkedinIn, youtube: FaYoutube, website: Globe, discord: SiDiscord, whatsapp: SiWhatsapp, viber: SiViber, threads: SiThreads, x: SiX, telegram: SiTelegram, spotify: SiSpotify };

type LiveCardPreviewProps = { draft: ProfileDraft; profilePhotoUrl?: string | null };

export function LiveCardPreview({ draft, profilePhotoUrl }: LiveCardPreviewProps) {
  const theme = getIndustryTheme(draft.industry);
  const style = {
    ...getThemeVariables(draft.industry),
    backgroundColor: theme.colors.background,
    backgroundImage: `linear-gradient(180deg, rgba(0, 0, 0, ${theme.overlayOpacity}) 0%, rgba(0, 0, 0, ${Math.min(theme.overlayOpacity + 0.12, 0.82)}) 100%), url("${theme.backgroundImage}"), ${theme.fallbackGradient}`,
  };

  return (
    <section className="space-y-4" aria-labelledby="preview-heading">
      <div className="flex items-end justify-between gap-4">
        <div><h2 id="preview-heading" className="text-base font-bold text-text-primary">Live card preview</h2><p className="mt-1 text-sm leading-6 text-text-secondary">Updates as you edit. Nothing is published yet.</p></div>
        <span className="hidden items-center gap-1.5 rounded-full bg-warning-surface px-3 py-1.5 text-[11px] font-bold text-warning sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-gold" /> Draft</span>
      </div>
      <div className="overflow-hidden rounded-[28px] border border-surface-inverse shadow-[var(--shadow-lg)]" style={style}>
        <div className="relative flex min-h-[680px] flex-col px-5 pb-6 pt-5 text-white">
          <div className="flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/25 text-xl text-white" aria-hidden>‹</span><span className="rounded-full border border-white/20 bg-black/25 px-3 py-2 text-[10px] font-extrabold tracking-[1px] text-white">TAPBAYAN CARDS</span></div>
          <div className="mt-8 text-center">
            <div className="mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-[3px] border-[var(--theme-accent)] bg-black/20 shadow-lg">
              {profilePhotoUrl ? <img src={profilePhotoUrl} alt="Profile preview" className="h-full w-full object-cover" /> : draft.name ? <span className="text-2xl font-extrabold">{draft.name.split(" ").map((part: any) => part[0]).join("").slice(0, 2).toUpperCase()}</span> : <Scissors size={35} className="text-[var(--theme-accent)]" />}
            </div>
            <p className="mt-4 text-[10px] font-bold uppercase tracking-[1.7px] text-[var(--theme-accent)]">{draft.business || "Your business"}</p><h3 className="mt-2 text-2xl font-extrabold tracking-[-.7px]">{draft.name || "Your name"}</h3><p className="mt-1 text-sm font-medium text-white/80">{draft.title || "Your title"}</p><p className="mx-auto mt-3 max-w-[260px] text-xs leading-5 text-white/75">{draft.bio || "Your short bio appears here."}</p>
          </div>
          <div className="mt-6 grid grid-cols-4 gap-2"><PreviewAction icon={<Download size={16} />} label="Save" /><PreviewAction icon={<Phone size={16} />} label="Call" /><PreviewAction icon={<MessageCircle size={16} />} label="SMS" /><PreviewAction icon={<Mail size={16} />} label="Email" /></div>
          <div className="mt-4 rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md"><p className="mb-3 text-xs font-bold">Connect with me</p><div className="grid grid-cols-3 gap-2">{draft.socials.filter((social: any) => social.enabled).map((social: any) => { const Icon = socialIcons[social.platform as keyof typeof socialIcons]; return <div key={social.platform} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/10 text-[9px] font-medium"><Icon size={15} /><span>{socialLabels[social.platform as keyof typeof socialLabels]}</span></div>; })}{!draft.socials.some((social: any) => social.enabled) ? <p className="col-span-3 py-3 text-center text-[10px] text-white/60">Enable a social link to show it here.</p> : null}</div></div>
          {draft.portfolio.length ? <div className="mt-4 rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md"><p className="mb-3 text-xs font-bold">My portfolio</p><div className="grid grid-cols-2 gap-2">{draft.portfolio.slice(0, 4).map((item: any) => <div key={item.id} className="aspect-square overflow-hidden rounded-xl bg-white/10">{item.imageUrl ? <img src={item.imageUrl} alt={item.alt ?? item.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center"><Scissors size={18} className="text-[var(--theme-accent)]" /></div>}</div>)}</div></div> : null}
          {draft.ctaEnabled ? <div className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--theme-accent)] px-4 text-xs font-extrabold text-[var(--theme-accent-foreground)]"><CalendarDays size={15} />{draft.cta?.label || "Your CTA"}</div> : null}
          <p className="mt-auto pt-5 text-center text-[10px] text-white/55">Powered by <span className="font-bold text-white/80">Tapbayan Cards</span></p>
        </div>
      </div>
    </section>
  );
}

function PreviewAction({ icon, label }: { icon: React.ReactNode; label: string }) { return <div className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/10 text-[9px] font-semibold"><span>{icon}</span><span>{label}</span></div>; }
