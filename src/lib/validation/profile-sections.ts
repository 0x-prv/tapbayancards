import { z } from "zod";
import { GAMING_ID_LIMIT, PROFILE_SECTION_ICONS, PROFILE_SECTION_TYPES, WEEK_DAYS, withLateBuiltInSections } from "@/types/profile-sections";

const identifier = z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9_-]+$/);
const title = z.string().trim().min(1).max(80);
const description = z.string().trim().max(1800);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const date = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/).refine((value) => {
  const parsed = new Date(`${value.length === 7 ? `${value}-01` : value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, value.length) === value;
});
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const sectionItem = z.object({
  id: z.string().trim().min(3).max(80).regex(/^(about-me|projects|skills|experience|highlights|work-services|education|certifications|achievements|testimonials|resume-cv|products|gallery|business-hours|location|booking|contact-me|gaming-ids|reviews|custom-[A-Za-z0-9_-]+)$/),
  type: z.enum(PROFILE_SECTION_TYPES),
  title,
  icon: z.enum(PROFILE_SECTION_ICONS),
  enabled: z.boolean(),
  order: z.number().int().min(0).max(30),
}).strict();

// Configurations saved before a late built-in section (such as Gaming IDs)
// existed are completed before validation, so they still parse.
export const profileSectionsConfigSchema = z.preprocess(withLateBuiltInSections, z.object({ version: z.literal(1), sections: z.array(sectionItem).min(16).max(31) }).strict().superRefine((config, context) => {
  const ids = new Set<string>(); const orders = new Set<number>(); const builtIns = new Set<string>(); let customCount = 0;
  config.sections.forEach((section, index) => {
    if (ids.has(section.id)) context.addIssue({ code: "custom", path: ["sections", index, "id"], message: "Section identifiers must be unique." });
    ids.add(section.id);
    if (orders.has(section.order)) context.addIssue({ code: "custom", path: ["sections", index, "order"], message: "Section order values must be unique." });
    orders.add(section.order);
    if (section.type === "custom") {
      customCount += 1;
      if (!section.id.startsWith("custom-")) context.addIssue({ code: "custom", path: ["sections", index, "id"], message: "Custom sections need a custom identifier." });
    } else {
      if (section.id !== section.type) context.addIssue({ code: "custom", path: ["sections", index, "id"], message: "Built-in section IDs are fixed." });
      builtIns.add(section.type);
    }
  });
  if (customCount > 12) context.addIssue({ code: "custom", path: ["sections"], message: "Profiles can have up to 12 custom sections." });
  for (const type of PROFILE_SECTION_TYPES.filter((value) => value !== "custom")) if (!builtIns.has(type)) context.addIssue({ code: "custom", path: ["sections"], message: `Missing built-in section: ${type}.` });
}));

const entryBase = { id: identifier, title, description };
const experience = z.object({ id: identifier, position: title, company: title, startDate: month, endDate: month.nullable(), current: z.boolean(), description }).strict().superRefine((item, context) => {
  if (item.current && item.endDate) context.addIssue({ code: "custom", path: ["endDate"], message: "Current positions cannot have an end date." });
  if (!item.current && !item.endDate) context.addIssue({ code: "custom", path: ["endDate"], message: "Add an end date or mark this as a current position." });
  if (!item.current && item.endDate && item.endDate < item.startDate) context.addIssue({ code: "custom", path: ["endDate"], message: "End date must be after the start date." });
});
const education = z.object({ id: identifier, school: title, program: title, startDate: month, endDate: month.nullable(), description }).strict().superRefine((item, context) => {
  if (item.endDate && item.endDate < item.startDate) context.addIssue({ code: "custom", path: ["endDate"], message: "End date must be after the start date." });
});
const externalLink = z.string().trim().max(2048).url().refine((value) => {
  try { const url = new URL(value); return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname) && !url.username && !url.password; } catch { return false; }
}, "Use a public http:// or https:// URL.");
const optionalExternalLink = externalLink.optional().or(z.literal(""));

// Gaming IDs: free-text game names (no fixed list). A UID is copied verbatim, so
// it is a single line of visible characters; spaces, "#" and "()" are allowed
// for formats such as "Name#TAG" or "123456789 (1234)".
const singleLine = /^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]*$/u;
const gamingId = z.object({
  id: identifier,
  game: z.string().trim().min(1, "Add a game name.").max(80).regex(singleLine, "Use a single line of text."),
  username: z.string().trim().max(64).regex(singleLine, "Use a single line of text."),
  uid: z.string().trim().min(1, "Add a UID or player ID.").max(64).regex(singleLine, "Use a single line of text."),
}).strict();

export const profileSectionContentSchema = z.object({
  version: z.literal(1),
  experience: z.array(experience).max(20),
  education: z.array(education).max(20),
  highlights: z.array(z.object({ ...entryBase, url: optionalExternalLink }).strict()).max(20),
  achievements: z.array(z.object({ ...entryBase, date: date.optional().or(z.literal("")), url: optionalExternalLink }).strict()).max(20),
  testimonials: z.array(z.object({ id: identifier, name: title, relationship: z.string().trim().max(120), text: z.string().trim().min(1).max(1800) }).strict()).max(20),
  products: z.array(z.object({ id: identifier, name: title, description, price: z.string().trim().max(80).optional().or(z.literal("")), url: optionalExternalLink }).strict()).max(30),
  businessHours: z.array(z.object({ day: z.enum(WEEK_DAYS), closed: z.boolean(), opens: time.nullable(), closes: time.nullable() }).strict()).max(7).superRefine((days, context) => {
    const seen = new Set<string>();
    days.forEach((entry, index) => {
      if (seen.has(entry.day)) context.addIssue({ code: "custom", path: [index, "day"], message: "Each day can appear once." });
      seen.add(entry.day);
      if (!entry.closed && (!entry.opens || !entry.closes || entry.opens >= entry.closes)) context.addIssue({ code: "custom", path: [index], message: "Open days need valid opening and closing times." });
      if (entry.closed && (entry.opens || entry.closes)) context.addIssue({ code: "custom", path: [index], message: "Closed days cannot include opening hours." });
    });
  }),
  location: z.object({ address: z.string().trim().max(500), mapUrl: optionalExternalLink }).strict().refine((value) => Boolean(value.address || value.mapUrl), "Add an address or map link.").nullable(),
  // Optional: absent in content saved before Gaming IDs existed, and in saves
  // from editors that predate it. Saving keeps the stored list when omitted.
  gamingIds: z.array(gamingId).max(GAMING_ID_LIMIT).superRefine((items, context) => {
    const seen = new Set<string>();
    items.forEach((item, index) => { if (seen.has(item.id)) context.addIssue({ code: "custom", path: [index, "id"], message: "Gaming ID entries must be unique." }); seen.add(item.id); });
  }).optional(),
  customSections: z.array(z.object({ id: z.string().regex(/^custom-[A-Za-z0-9_-]+$/).max(80), text: z.string().trim().max(4000), links: z.array(z.object({ label: title, url: externalLink }).strict()).max(8) }).strict()).max(12).superRefine((items, context) => {
    const seen = new Set<string>();
    items.forEach((item, index) => { if (seen.has(item.id)) context.addIssue({ code: "custom", path: [index, "id"], message: "Custom section identifiers must be unique." }); seen.add(item.id); });
  }),
}).strict();

export type ProfileSectionsConfigInput = z.infer<typeof profileSectionsConfigSchema>;
export type ProfileSectionContentInput = z.infer<typeof profileSectionContentSchema>;
