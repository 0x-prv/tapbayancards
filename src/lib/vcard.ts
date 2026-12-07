export type VCardProfile = {
  name: string;
  business: string;
  title: string;
  phone: string;
  email: string;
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

export function buildVCardDataUrl(profile: VCardProfile): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${escapeVCardValue(profile.name)}`,
    `ORG:${escapeVCardValue(profile.business)}`,
    `TITLE:${escapeVCardValue(profile.title)}`,
  ];

  if (profile.phone.trim()) lines.push(`TEL;TYPE=CELL:${escapeVCardValue(profile.phone.trim())}`);
  if (profile.email.trim()) lines.push(`EMAIL:${escapeVCardValue(profile.email.trim())}`);
  lines.push("END:VCARD");

  return `data:text/vcard;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}
