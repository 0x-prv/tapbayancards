import type { PortfolioItem } from "../types/portfolio.ts";
import type { SocialLink } from "../types/social.ts";

export function isValidPhoneNumber(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function getPhoneDestination(value: string): string | null {
  if (!isValidPhoneNumber(value)) return null;
  const digits = value.replace(/\D/g, "");
  return `${value.trim().startsWith("+") ? "+" : ""}${digits}`;
}

export function isValidEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function getPublicSocialLinks(links: SocialLink[]): SocialLink[] {
  const seenPlatforms = new Set<SocialLink["platform"]>();

  return links.filter((link) => {
    if (!link.enabled || seenPlatforms.has(link.platform)) return false;

    try {
      const url = new URL(link.url);
      if (
        (url.protocol !== "https:" && url.protocol !== "http:") ||
        url.username ||
        url.password
      ) {
        return false;
      }
    } catch {
      return false;
    }

    seenPlatforms.add(link.platform);
    return true;
  });
}

export function getPublicCtaUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || /[\r\n]/.test(trimmed)) return null;

  try {
    const url = new URL(trimmed);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.username || url.password ? null : trimmed;
    }
    if (url.protocol === "mailto:") {
      const recipient = trimmed.slice("mailto:".length).split("?")[0];
      return isValidEmailAddress(decodeURIComponent(recipient)) ? trimmed : null;
    }
    if (url.protocol === "tel:") {
      const destination = getPhoneDestination(trimmed.slice("tel:".length));
      return destination ? `tel:${destination}` : null;
    }
  } catch {
    return null;
  }

  return null;
}

export function isExternalHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

export function getUniquePortfolioItems(items: PortfolioItem[]): PortfolioItem[] {
  const seenIds = new Set<string>();

  return items.filter((item) => {
    if (seenIds.has(item.id)) return false;
    seenIds.add(item.id);
    return true;
  });
}
