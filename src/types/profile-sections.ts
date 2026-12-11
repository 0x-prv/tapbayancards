export const PROFILE_SECTION_TYPES = [
  "about-me", "projects", "skills", "experience", "highlights", "work-services", "education", "certifications", "achievements", "testimonials", "resume-cv", "products", "business-hours", "location", "booking", "contact-me", "gallery", "gaming-ids", "reviews", "custom",
] as const;
export type ProfileSectionType = (typeof PROFILE_SECTION_TYPES)[number];

export const PROFILE_SECTION_ICONS = [
  "user", "folder", "wrench", "briefcase", "sparkles", "building", "graduation-cap", "award", "trophy", "quote", "file-text", "package", "clock", "map-pin", "calendar", "mail", "star", "heart", "globe", "camera", "gamepad",
] as const;
export type ProfileSectionIcon = (typeof PROFILE_SECTION_ICONS)[number];
export type BuiltInProfileSectionType = Exclude<ProfileSectionType, "custom">;
export type CustomSectionId = `custom-${string}`;

export const PROFILE_SECTION_REGISTRY = [
  { id: "about-me", type: "about-me", title: "About Me", icon: "user", contentModel: "profile.bio", existing: true, publicRenderable: true },
  { id: "projects", type: "projects", title: "Projects", icon: "folder", contentModel: "portfolio_projects", existing: true, publicRenderable: true },
  { id: "skills", type: "skills", title: "Skills", icon: "wrench", contentModel: "profile.skills", existing: true, publicRenderable: true },
  { id: "experience", type: "experience", title: "Experience", icon: "briefcase", contentModel: "section_content.experience", existing: false, publicRenderable: true },
  { id: "highlights", type: "highlights", title: "Highlights", icon: "sparkles", contentModel: "section_content.highlights", existing: false, publicRenderable: true },
  { id: "work-services", type: "work-services", title: "Work & Services", icon: "building", contentModel: "profile.businessServices", existing: true, publicRenderable: true },
  { id: "education", type: "education", title: "Education", icon: "graduation-cap", contentModel: "section_content.education", existing: false, publicRenderable: true },
  { id: "certifications", type: "certifications", title: "Certifications", icon: "award", contentModel: "profile.certifications", existing: true, publicRenderable: true },
  { id: "achievements", type: "achievements", title: "Achievements", icon: "trophy", contentModel: "section_content.achievements", existing: false, publicRenderable: true },
  { id: "testimonials", type: "testimonials", title: "Testimonials", icon: "quote", contentModel: "section_content.testimonials", existing: false, publicRenderable: true },
  { id: "resume-cv", type: "resume-cv", title: "Resume / CV", icon: "file-text", contentModel: "profile.resume", existing: true, publicRenderable: true },
  { id: "products", type: "products", title: "Products", icon: "package", contentModel: "section_content.products", existing: false, publicRenderable: true },
  { id: "business-hours", type: "business-hours", title: "Business Hours", icon: "clock", contentModel: "section_content.businessHours", existing: false, publicRenderable: true },
  { id: "location", type: "location", title: "Location", icon: "map-pin", contentModel: "section_content.location", existing: false, publicRenderable: true },
  { id: "booking", type: "booking", title: "Booking", icon: "calendar", contentModel: "profile.cta", existing: true, publicRenderable: true },
  { id: "contact-me", type: "contact-me", title: "Contact Me", icon: "mail", contentModel: "profile.contact", existing: true, publicRenderable: true },
  { id: "gallery", type: "gallery", title: "Gallery", icon: "camera", contentModel: "gallery_albums/gallery_photos", existing: false, publicRenderable: true },
  { id: "gaming-ids", type: "gaming-ids", title: "Gaming IDs", icon: "gamepad", contentModel: "section_content.gamingIds", existing: false, publicRenderable: true },
  { id: "reviews", type: "reviews", title: "Reviews", icon: "star", contentModel: "profile_reviews", existing: false, publicRenderable: true },
] as const satisfies ReadonlyArray<{ id: BuiltInProfileSectionType; type: BuiltInProfileSectionType; title: string; icon: ProfileSectionIcon; contentModel: string; existing: boolean; publicRenderable: boolean }>;

export type ProfileSectionItem = {
  id: BuiltInProfileSectionType | CustomSectionId;
  type: ProfileSectionType;
  title: string;
  icon: ProfileSectionIcon;
  enabled: boolean;
  order: number;
};

export type ProfileSectionsConfig = { version: 1; sections: ProfileSectionItem[] };
export type SectionEntry = { id: string; title: string; description: string };
export type ExperienceEntry = { id: string; position: string; company: string; startDate: string; endDate: string | null; current: boolean; description: string };
export type EducationEntry = { id: string; school: string; program: string; startDate: string; endDate: string | null; description: string };
export type HighlightEntry = SectionEntry & { url?: string };
export type AchievementEntry = SectionEntry & { date?: string; url?: string };
export type TestimonialEntry = { id: string; name: string; relationship: string; text: string };
export type ProductEntry = { id: string; name: string; description: string; price?: string; url?: string };
export const WEEK_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
export type BusinessHourDay = { day: (typeof WEEK_DAYS)[number]; closed: boolean; opens: string | null; closes: string | null };
export type LocationContent = { address: string; mapUrl?: string };
/** A player account on a game: the UID is what visitors copy to add or find the owner in-game. */
export type GamingIdEntry = { id: string; game: string; username: string; uid: string };
export const GAMING_ID_LIMIT = 20;
/** Suggestions only: owners may type any game name. */
export const SUGGESTED_GAMES = ["Mobile Legends: Bang Bang", "Call of Duty: Mobile", "PUBG Mobile", "Roblox", "Valorant", "Wild Rift", "Genshin Impact", "Free Fire", "Honor of Kings", "Clash of Clans"] as const;
export type CustomSectionContent = { id: CustomSectionId; text: string; links: Array<{ label: string; url: string }> };

export type ProfileSectionContent = {
  version: 1;
  experience: ExperienceEntry[];
  education: EducationEntry[];
  highlights: HighlightEntry[];
  achievements: AchievementEntry[];
  testimonials: TestimonialEntry[];
  products: ProductEntry[];
  businessHours: BusinessHourDay[];
  location: LocationContent | null;
  /** Absent in section_content_json saved before Gaming IDs existed; parsing fills it with []. */
  gamingIds?: GamingIdEntry[];
  customSections: CustomSectionContent[];
};

/** Optional built-ins that start disabled: the owner turns them on. */
export const DISABLED_BY_DEFAULT_SECTIONS: ReadonlySet<BuiltInProfileSectionType> = new Set<BuiltInProfileSectionType>(["gallery", "reviews"]);

export function createDefaultSectionConfig(): ProfileSectionsConfig {
  return { version: 1, sections: PROFILE_SECTION_REGISTRY.map(({ id, type, title, icon }, order) => ({ id, type, title, icon, enabled: !DISABLED_BY_DEFAULT_SECTIONS.has(type), order })) };
}

export function createEmptySectionContent(): ProfileSectionContent & { gamingIds: GamingIdEntry[] } {
  return { version: 1, experience: [], education: [], highlights: [], achievements: [], testimonials: [], products: [], businessHours: [], location: null, gamingIds: [], customSections: [] };
}

/** Built-in sections added after profiles already saved a section configuration. */
export const LATE_BUILT_IN_SECTIONS = ["gaming-ids", "reviews"] as const satisfies ReadonlyArray<BuiltInProfileSectionType>;

/**
 * Configurations saved before a late built-in existed lack its entry. Append it
 * (after every saved section, so the owner's order is untouched) instead of
 * rejecting the whole configuration. Unrecognized shapes pass through unchanged.
 */
export function withLateBuiltInSections(value: unknown): unknown {
  if (!value || typeof value !== "object" || !Array.isArray((value as { sections?: unknown }).sections)) return value;
  const sections = (value as { sections: unknown[] }).sections;
  const ids = new Set(sections.map((section) => (section && typeof section === "object" ? (section as { id?: unknown }).id : undefined)));
  const missing = LATE_BUILT_IN_SECTIONS.filter((type) => !ids.has(type));
  if (!missing.length) return value;
  let nextOrder = sections.reduce<number>((max, section) => {
    const order = section && typeof section === "object" ? (section as { order?: unknown }).order : undefined;
    return typeof order === "number" && Number.isFinite(order) && order > max ? order : max;
  }, -1) + 1;
  const additions = missing.map((type) => {
    const entry = PROFILE_SECTION_REGISTRY.find((item) => item.type === type)!;
    return { id: entry.id, type: entry.type, title: entry.title, icon: entry.icon, enabled: !DISABLED_BY_DEFAULT_SECTIONS.has(entry.type), order: nextOrder++ };
  });
  return { ...(value as object), sections: [...sections, ...additions] };
}

export function moveSectionEntry<T>(entries: readonly T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || target < 0 || target >= entries.length) return [...entries];
  const moved = [...entries];
  [moved[index], moved[target]] = [moved[target], moved[index]];
  return moved;
}
