import type { ProfileCta, PublicProfile } from "@/types/profile";

export type ContactActionKind = "save" | "call" | "sms" | "email";

export type ContactActionDestination = {
  kind: ContactActionKind;
  href: string;
};

export function getContactActionDestinations(profile: Pick<PublicProfile, "phone" | "email">, vcardUrl: string): ContactActionDestination[] {
  const actions: ContactActionDestination[] = [{ kind: "save", href: vcardUrl }];
  const phone = profile.phone.trim();
  const email = profile.email.trim();

  const phoneDigits = phone.replace(/\D/g, "");
  if (/^[+()\d.\-\s]+$/.test(phone) && phoneDigits.length >= 7 && phoneDigits.length <= 15) {
    actions.push({ kind: "call", href: `tel:${phone}` });
    actions.push({ kind: "sms", href: `sms:${phone}` });
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) actions.push({ kind: "email", href: `mailto:${email}` });

  return actions;
}

export function isValidPublicCta(cta: ProfileCta | null | undefined): cta is ProfileCta {
  if (!cta?.label.trim() || !cta.url.trim()) return false;

  try {
    const url = new URL(cta.url);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}
