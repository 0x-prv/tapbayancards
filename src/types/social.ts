export const SOCIAL_PLATFORMS = [
  "facebook",
  "instagram",
  "tiktok",
  "linkedin",
  "youtube",
  "website",
  "discord",
  "whatsapp",
  "viber",
  "threads",
  "x",
  "telegram",
  "spotify",
] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export function isSocialPlatform(value: unknown): value is SocialPlatform {
  return (SOCIAL_PLATFORMS as readonly unknown[]).includes(value);
}

export interface SocialLink {
  platform: SocialPlatform;
  url: string;
  enabled: boolean;
}

export interface SocialPlatformMeta {
  label: string;
  placeholder: string;
}

export const SOCIAL_PLATFORM_META: Record<SocialPlatform, SocialPlatformMeta> = {
  facebook: { label: "Facebook", placeholder: "https://facebook.com/yourname" },
  instagram: { label: "Instagram", placeholder: "https://instagram.com/yourname" },
  tiktok: { label: "TikTok", placeholder: "https://tiktok.com/@yourname" },
  linkedin: { label: "LinkedIn", placeholder: "https://linkedin.com/in/yourname" },
  youtube: { label: "YouTube", placeholder: "https://youtube.com/@yourname" },
  website: { label: "Website", placeholder: "https://yourwebsite.com" },
  discord: { label: "Discord", placeholder: "https://discord.com/users/… or https://discord.gg/…" },
  whatsapp: { label: "WhatsApp", placeholder: "+639171234567 or https://wa.me/639171234567" },
  viber: { label: "Viber", placeholder: "09171234567 or +639171234567" },
  threads: { label: "Threads", placeholder: "@username or https://threads.net/@username" },
  x: { label: "X (Twitter)", placeholder: "@username or https://x.com/username" },
  telegram: { label: "Telegram", placeholder: "@username or https://t.me/username" },
  spotify: { label: "Spotify", placeholder: "https://open.spotify.com/…" },
};

const LEGACY_HOSTS: Partial<Record<SocialPlatform, string[]>> = { facebook: ["facebook.com", "www.facebook.com", "m.facebook.com"], instagram: ["instagram.com", "www.instagram.com"], tiktok: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com"], linkedin: ["linkedin.com", "www.linkedin.com"], youtube: ["youtube.com", "www.youtube.com", "youtu.be"], website: [], };

function parseHttpUrl(input: string): URL | null {
  try {
    const url = new URL(input);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

/**
 * Viber has no web chat, so its link is the app's own deep link. The number is
 * kept in international form; a Philippine mobile number typed the local way
 * (09XXXXXXXXX) is read as +63.
 */
function viberNumber(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const international = !input.trim().startsWith("+") && /^09\d{9}$/.test(digits) ? `63${digits.slice(1)}` : digits;
  return /^[1-9]\d{7,14}$/.test(international) ? international : null;
}

function viberChatLink(phone: string): string {
  return `viber://chat?number=%2B${phone}`;
}

function isHost(url: URL, hosts: readonly string[]): boolean {
  return hosts.includes(url.hostname.toLowerCase());
}

/**
 * Canonicalizes an owner-supplied handle or link for one platform.
 * Returns "" for empty input and null when the value cannot be trusted.
 */
export function normalizeSocialUrl(platform: SocialPlatform, input: string): string | null {
  const value = input.trim();
  if (!value) return "";

  if (platform === "whatsapp" && /^\+?[\d\s().-]+$/.test(value)) {
    const phone = value.replace(/\D/g, "");
    return /^[1-9]\d{7,14}$/.test(phone) ? `https://wa.me/${phone}` : null;
  }

  if (platform === "viber") {
    if (/^\+?[\d\s().-]+$/.test(value)) {
      const phone = viberNumber(value);
      return phone ? viberChatLink(phone) : null;
    }
    try {
      const url = new URL(value);
      if (url.protocol !== "viber:" || !["chat", "add"].includes(url.hostname.toLowerCase()) || !["", "/"].includes(url.pathname) || url.username || url.password || url.port || url.hash) return null;
      const number = url.searchParams.get("number") ?? "";
      const phone = /^\+?\d+$/.test(number) ? viberNumber(number) : null;
      return phone ? viberChatLink(phone) : null;
    } catch {
      return null;
    }
  }

  if (["threads", "x", "telegram"].includes(platform) && /^@?[A-Za-z0-9_.]{1,30}$/.test(value)) {
    const username = value.replace(/^@/, "");
    if (platform === "threads") return `https://threads.net/@${username}`;
    if (platform === "x") return `https://x.com/${username}`;
    return `https://t.me/${username}`;
  }

  const url = parseHttpUrl(value);
  if (!url) return null;
  const path = url.pathname.split("/").filter(Boolean);

  if (platform === "discord") {
    if (isHost(url, ["discord.gg"]) && path.length === 1 && /^[A-Za-z0-9-]+$/.test(path[0])) return `https://discord.gg/${path[0]}`;
    if (isHost(url, ["discord.com", "www.discord.com", "discordapp.com", "www.discordapp.com"]) && path.length === 2 && path[0] === "users" && /^\d{17,20}$/.test(path[1])) return `https://discord.com/users/${path[1]}`;
    if (isHost(url, ["discord.com", "www.discord.com"]) && path.length === 2 && path[0] === "invite" && /^[A-Za-z0-9-]+$/.test(path[1])) return `https://discord.com/invite/${path[1]}`;
    return null;
  }

  if (platform === "whatsapp") {
    if (isHost(url, ["wa.me"]) && path.length === 1 && /^[1-9]\d{7,14}$/.test(path[0])) return `https://wa.me/${path[0]}${url.search}`;
    if (isHost(url, ["api.whatsapp.com"]) && path[0] === "send") {
      const phone = (url.searchParams.get("phone") ?? "").replace(/\D/g, "");
      return /^[1-9]\d{7,14}$/.test(phone) ? `https://wa.me/${phone}` : null;
    }
    return null;
  }

  if (platform === "threads") {
    if (!isHost(url, ["threads.net", "www.threads.net"]) || path.length !== 1 || !/^@[A-Za-z0-9_.]{1,30}$/.test(path[0])) return null;
    return `https://threads.net/${path[0]}`;
  }

  if (platform === "x") {
    if (
      !isHost(url, ["x.com", "www.x.com", "twitter.com", "www.twitter.com"]) ||
      path.length !== 1 ||
      !/^[A-Za-z0-9_]{1,15}$/.test(path[0]) ||
      ["home", "explore", "search", "intent", "share", "i"].includes(path[0].toLowerCase())
    ) return null;
    return `https://x.com/${path[0]}`;
  }

  if (platform === "telegram") {
    if (!isHost(url, ["t.me", "www.t.me", "telegram.me", "www.telegram.me"]) || path.length !== 1 || !/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(path[0])) return null;
    return `https://t.me/${path[0]}`;
  }

  if (platform === "spotify") {
    if (!isHost(url, ["open.spotify.com", "www.spotify.com"]) || path.length < 2 || !/^(user|artist|playlist|album|track|show|episode|collection|genre|search)$/.test(path[0])) return null;
    return `https://open.spotify.com/${path.map(encodeURIComponent).join("/")}${url.search}`;
  }

  if (platform === "website") return url.href;

  const hosts = LEGACY_HOSTS[platform] ?? [];
  if (!isHost(url, hosts) || path.length === 0) return null;
  return url.href;
}

/** True when the destination is a web page; false for app links such as Viber's. */
export function isWebSocialUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Returns an owner-facing message when the value is not a usable link, otherwise undefined. */
export function validateSocialUrl(platform: SocialPlatform, input: string): string | undefined {
  if (!input.trim()) return "Enter a link or username in a supported format.";
  if (!normalizeSocialUrl(platform, input)) {
    if (!parseHttpUrl(input.trim()) && ["facebook", "instagram", "tiktok", "linkedin", "youtube", "website"].includes(platform)) {
      return "Enter a valid URL, including https://.";
    }
    if (platform === "viber") return "Enter your Viber number, like 09171234567 or +639171234567.";
    return `Enter a valid ${SOCIAL_PLATFORM_META[platform].label} link.`;
  }
  return undefined;
}
