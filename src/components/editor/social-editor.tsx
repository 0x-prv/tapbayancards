"use client";
import { Globe, Send } from "lucide-react";
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok, FaYoutube } from "react-icons/fa6";
import { SiDiscord, SiSpotify, SiTelegram, SiThreads, SiViber, SiWhatsapp, SiX } from "react-icons/si";
import type { FieldErrors, ProfileDraft } from "@/components/owner/owner-types";
import { normalizeSocialUrl, SOCIAL_PLATFORM_META, type SocialPlatform } from "@/types/social";
const socialIcons = {
    facebook: FaFacebookF,
    instagram: FaInstagram,
    tiktok: FaTiktok,
    linkedin: FaLinkedinIn,
    youtube: FaYoutube,
    website: Globe,
    discord: SiDiscord,
    whatsapp: SiWhatsapp,
    viber: SiViber,
    threads: SiThreads,
    x: SiX,
    telegram: SiTelegram,
    spotify: SiSpotify
};
export function SocialEditor({ draft, errors, onToggle, onUrlChange }: {
    draft: ProfileDraft;
    errors: FieldErrors;
    onToggle: (platform: SocialPlatform) => void;
    onUrlChange: (platform: SocialPlatform, url: string) => void;
}) {
    return <section aria-label="Social links">
      <p className="editor-section-note">
        Turn on the places you want to show. Add your page address so people can find you.
      </p>
      <div className="divide-y divide-border border-y border-border">
        {draft.socials.map((social) => {
                    const meta = SOCIAL_PLATFORM_META[social.platform];
                    const Icon = socialIcons[social.platform];
                    const error = errors.socials?.[social.platform];
                    return <div className="py-4 first:pt-0 last:pb-0" key={social.platform}>
          <div className="flex items-center gap-3">
            <Icon aria-hidden="true" className="shrink-0 text-brand" size={19} />
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-text-primary">{meta.label}</p>
              <p className="mt-0.5 text-sm text-text-secondary">
                {social.enabled ? "Visible on your public card" : "Hidden from your public card"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={social.enabled}
              aria-label={`${social.enabled ? "Disable" : "Enable"} ${meta.label}`}
              onClick={() => onToggle(social.platform)}
              className={`relative flex h-11 w-14 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${social.enabled ? "bg-brand" : "bg-border-strong"}`}
            >
              <span
                aria-hidden="true"
                className={`h-9 w-9 rounded-full bg-surface shadow-[var(--shadow-xs)] transition-transform ${social.enabled ? "translate-x-3" : "translate-x-0"}`}
              />
            </button>
          </div>
          {social.enabled ? <div className="mt-3 pl-8 sm:pl-9">
            <label htmlFor={`social-${social.platform}`} className="form-label sr-only">
              {meta.label}
              {" URL"}
            </label>
            <div className="flex items-center gap-2 border-b border-border-strong focus-within:border-brand">
              <Send aria-hidden="true" className="shrink-0 text-text-muted" size={15} />
              <input
                id={`social-${social.platform}`}
                type="text"
                inputMode="url"
                value={social.url}
                onChange={(event) => onUrlChange(social.platform, event.target.value)}
                onBlur={(event) => {
                                                    const normalized = normalizeSocialUrl(social.platform, event.currentTarget.value);
                                                    if (normalized) onUrlChange(social.platform, normalized);
                                                }}
                placeholder={meta.placeholder}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `social-${social.platform}-error` : undefined}
                className="min-h-11 min-w-0 flex-1 bg-transparent py-2 text-[16px] text-text-primary outline-none placeholder:text-text-muted"
              />
            </div>
            {error ? <p id={`social-${social.platform}-error`} className="mt-2 text-sm font-semibold text-danger">
              {error}
            </p> : null}
          </div> : null}
        </div>;
                })}
      </div>
    </section>;
}
