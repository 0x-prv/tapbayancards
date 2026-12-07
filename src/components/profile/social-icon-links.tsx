import { Globe } from "lucide-react";
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaTiktok, FaYoutube } from "react-icons/fa6";
import { SiDiscord, SiSpotify, SiTelegram, SiThreads, SiWhatsapp, SiX } from "react-icons/si";
import type { IconType } from "react-icons";
import { normalizeSocialUrl, SOCIAL_PLATFORM_META, type SocialLink, type SocialPlatform } from "@/types/social";

const socialIcons: Record<SocialPlatform, IconType | typeof Globe> = { facebook: FaFacebookF, instagram: FaInstagram, tiktok: FaTiktok, linkedin: FaLinkedinIn, youtube: FaYoutube, website: Globe, discord: SiDiscord, whatsapp: SiWhatsapp, threads: SiThreads, x: SiX, telegram: SiTelegram, spotify: SiSpotify, };

export function getVisibleSocialLinks(socials: SocialLink[]): SocialLink[] {
  const platforms = new Set<SocialPlatform>();
  const urls = new Set<string>();
  return socials.filter((social) => {
    if (!social.enabled || platforms.has(social.platform) || !normalizeSocialUrl(social.platform, social.url)) return false;
    const normalizedUrl = new URL(normalizeSocialUrl(social.platform, social.url)!).href.replace(/\/$/, "");
    if (urls.has(normalizedUrl)) return false;
    platforms.add(social.platform);
    urls.add(normalizedUrl);
    return true;
  });
}

export function SocialIconLinks({ socials, profileName, interactive = true }: { socials: SocialLink[]; profileName: string; interactive?: boolean }) {
  const links = getVisibleSocialLinks(socials);
  if (!links.length) return null;

  return (
    <ul className="profile-social-icons" aria-label={interactive ? `Social profiles for ${profileName}` : undefined}>
      {links.map(({ platform, url }) => {
        const { label } = SOCIAL_PLATFORM_META[platform];
        const Icon = socialIcons[platform];
        const destination = normalizeSocialUrl(platform, url) ?? url;
        return (
          <li key={platform}>
            {interactive ? (
              <a className="profile-social-icon-link" href={destination} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} for ${profileName}`}>
                <Icon aria-hidden="true" size={19} />
              </a>
            ) : (
              <span className="profile-social-icon-link" aria-hidden="true"><Icon size={19} /></span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
