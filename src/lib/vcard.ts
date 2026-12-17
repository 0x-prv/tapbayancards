import { normalizeProfileIdentity, type ProfileIdentity } from "../types/profile-identity.ts";

export type VCardProfile = {
  name: string;
  business: string;
  title: string;
  phone: string;
  email: string;
  identity?: Partial<ProfileIdentity> | null;
};

function escapeVCardValue(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .replaceAll("\n", "\\n")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,");
}

export function sanitizeVCardFilename(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("&", " and ")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 80)
    .replace(/-+$/g, "");

  return `${slug || "tapbayan-contact"}.vcf`;
}

/**
 * The contact's name always comes from the owner's Full Name and nothing else.
 *
 * Contacts apps show ORG as the contact's name when FN/N are blank, so ORG is
 * only written when there is a Full Name to show instead. Without one, the
 * organization is kept as a NOTE line so it is still saved but never becomes
 * the contact's name. Professional profiles use Company / Business as ORG;
 * student profiles use School / University, with the student status and
 * course as TITLE; gamer profiles use Team / Guild, with the IGN and main game
 * as TITLE. The other profile types' stored values are never included.
 */
export function buildVCardLines(profile: VCardProfile): string[] {
  const fullName = profile.name.trim();
  const identity = normalizeProfileIdentity(profile.identity);
  const type = identity.profileType;
  const organization = type === "student" ? identity.school : type === "gamer" ? identity.team : profile.business.trim();
  const organizationLabel = type === "student" ? "School / University" : type === "gamer" ? "Team / Guild" : "Company / Business";
  const title = type === "student"
    ? [identity.studentStatus, identity.course].filter(Boolean).join(", ")
    : type === "gamer"
      ? [identity.ign ? `IGN ${identity.ign}` : "", identity.mainGame].filter(Boolean).join(", ")
      : profile.title.trim();

  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    // N carries the whole Full Name as the given name: splitting names such as
    // "Maria dela Cruz" into family/given parts guesses wrong too often.
    `N:;${escapeVCardValue(fullName)};;;`,
    `FN:${escapeVCardValue(fullName)}`,
  ];
  if (organization && fullName) lines.push(`ORG:${escapeVCardValue(organization)}`);
  if (title) lines.push(`TITLE:${escapeVCardValue(title)}`);
  if (profile.phone.trim()) lines.push(`TEL;TYPE=CELL:${escapeVCardValue(profile.phone.trim())}`);
  if (profile.email.trim()) lines.push(`EMAIL:${escapeVCardValue(profile.email.trim())}`);
  if (organization && !fullName) lines.push(`NOTE:${escapeVCardValue(`${organizationLabel}: ${organization}`)}`);
  lines.push("END:VCARD");
  return lines;
}

export function buildVCardDataUrl(profile: VCardProfile): string {
  return `data:text/vcard;charset=utf-8,${encodeURIComponent(buildVCardLines(profile).join("\r\n"))}`;
}
