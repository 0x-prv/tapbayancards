import { getContactActionDestinations, isValidPublicCta } from "@/lib/profile-actions";
import { createDefaultSectionConfig, createEmptySectionContent, PROFILE_SECTION_REGISTRY, type ProfileSectionContent, type ProfileSectionType } from "@/types/profile-sections";
import type { PublicProfile } from "@/types/profile";

export type ProfileNavigationSection = { id: string; type: ProfileSectionType; label: string; icon: string; order: number };
const registryByType = new Map(PROFILE_SECTION_REGISTRY.map((entry) => [entry.type, entry]));

function safeHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try { const url = new URL(value); return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname) && !url.username && !url.password; } catch { return false; }
}

function hasBusinessContent(profile: PublicProfile): boolean {
  return Boolean(profile.businessName?.trim() || profile.businessDescription?.trim() || profile.businessLogoUrl || safeHttpUrl(profile.businessWebsite) || profile.businessServices?.some((entry) => entry.title.trim()) || profile.businessLinks?.some((entry) => entry.label.trim() && safeHttpUrl(entry.url)));
}

/** Only entries with a game name and a UID are shown: a UID is what visitors come for. */
export function publicGamingIds<T extends { game: string; uid: string }>(entries: readonly T[] | undefined): T[] {
  return (entries ?? []).filter((entry) => entry.game.trim() && entry.uid.trim());
}

function hasGamingIds(entries: ProfileSectionContent["gamingIds"] | undefined): boolean {
  return publicGamingIds(entries).length > 0;
}

export function hasProfileSectionContent(profile: PublicProfile, type: ProfileSectionType, id: string, availability?: { projects?: boolean; gallery?: boolean }): boolean {
  const content = profile.sectionContent ?? createEmptySectionContent();
  switch (type) {
    case "about-me": return Boolean(profile.bio?.trim());
    case "projects": return availability?.projects ?? Boolean(profile.portfolio?.some((entry) => entry.title.trim()));
    case "gallery": return availability?.gallery ?? Boolean(profile.galleryPreview?.length);
    case "skills": return Boolean(profile.skills?.some((entry) => entry.name.trim()));
    case "experience": return Boolean(content.experience.some((entry) => entry.position.trim() || entry.company.trim() || entry.description.trim()));
    case "highlights": return Boolean(content.highlights.some((entry) => entry.title.trim() || entry.description.trim() || safeHttpUrl(entry.url)));
    case "work-services": return hasBusinessContent(profile);
    case "education": return Boolean(content.education.some((entry) => entry.school.trim() || entry.program.trim() || entry.description.trim()));
    case "certifications": return Boolean(profile.certifications?.some((entry) => entry.title.trim()));
    case "achievements": return Boolean(content.achievements.some((entry) => entry.title.trim() || entry.description.trim()));
    case "testimonials": return Boolean(content.testimonials.some((entry) => entry.name.trim() && entry.text.trim()));
    case "resume-cv": return Boolean(profile.resume?.isPublic);
    case "products": return Boolean(content.products.some((entry) => entry.name.trim()));
    case "business-hours": return Boolean(content.businessHours.some((day) => day.closed || Boolean(day.opens && day.closes)));
    case "location": return Boolean(content.location?.address.trim() || safeHttpUrl(content.location?.mapUrl));
    case "booking": return isValidPublicCta(profile.cta);
    case "gaming-ids": return hasGamingIds(content.gamingIds);
    // Enabled is enough: the section carries the visitor review form even
    // before any review is approved.
    case "reviews": return true;
    case "contact-me": return getContactActionDestinations(profile, "#").some((action) => action.kind !== "save");
    case "custom": {
      const custom = content.customSections.find((entry) => entry.id === id);
      return Boolean(custom && (custom.text.trim() || custom.links.some((link) => link.label.trim() && safeHttpUrl(link.url))));
    }
  }
}

export function getProfileNavigationSections(profile: PublicProfile, availability?: { projects?: boolean; gallery?: boolean }): ProfileNavigationSection[] {
  const config = profile.sectionsConfig?.version === 1 ? profile.sectionsConfig : createDefaultSectionConfig();
  return config.sections.filter((section) => section.enabled && hasProfileSectionContent(profile, section.type, section.id, availability))
    .sort((a, b) => a.order - b.order)
    .flatMap((section) => {
      const builtin = registryByType.get(section.type as Exclude<ProfileSectionType, "custom">);
      if (!builtin && section.type !== "custom") return [];
      return [{ id: section.id, type: section.type, label: section.title || builtin?.title || "Custom Section", icon: section.icon, order: section.order }];
    });
}

/** Strip configured-off section content before it crosses the public boundary. */
export function filterPublicProfileSections(profile: PublicProfile, availability?: { projects?: boolean; gallery?: boolean }): PublicProfile {
  const visible = new Set(getProfileNavigationSections(profile, availability).map((section) => section.type === "custom" ? section.id : section.type));
  const content = profile.sectionContent ?? createEmptySectionContent();
  const customVisible = new Set([...visible].filter((id) => id.startsWith("custom-")));
  const sectionsConfig = profile.sectionsConfig?.version === 1 ? profile.sectionsConfig : createDefaultSectionConfig();
  return {
    ...profile,
    galleryPreview: visible.has("gallery") ? (profile.galleryPreview ?? []).slice(0, 100) : [],
    sectionsConfig: { version: 1, sections: sectionsConfig.sections.filter((section) => visible.has(section.type === "custom" ? section.id : section.type)) },
    // Contact details are stored on the profile for the owner, but cross the
    // public boundary only when Contact Me has readable, enabled content.
    phone: visible.has("contact-me") ? profile.phone : "",
    email: visible.has("contact-me") ? profile.email : "",
    bio: visible.has("about-me") ? profile.bio : "",
    portfolio: visible.has("projects") ? profile.portfolio : [],
    skills: visible.has("skills") ? profile.skills : [],
    businessName: visible.has("work-services") ? profile.businessName : "",
    businessDescription: visible.has("work-services") ? profile.businessDescription : "",
    businessLogoUrl: visible.has("work-services") ? profile.businessLogoUrl : undefined,
    businessWebsite: visible.has("work-services") ? profile.businessWebsite : "",
    businessServices: visible.has("work-services") ? profile.businessServices : [],
    businessLinks: visible.has("work-services") ? profile.businessLinks : [],
    certifications: visible.has("certifications") ? profile.certifications : [],
    resume: visible.has("resume-cv") && profile.resume?.isPublic ? profile.resume : undefined,
    cta: visible.has("booking") ? profile.cta : undefined,
    reviews: visible.has("reviews") ? profile.reviews : undefined,
    sectionContent: {
      version: 1,
      experience: visible.has("experience") ? content.experience : [],
      highlights: visible.has("highlights") ? content.highlights : [],
      education: visible.has("education") ? content.education : [],
      achievements: visible.has("achievements") ? content.achievements : [],
      testimonials: visible.has("testimonials") ? content.testimonials : [],
      products: visible.has("products") ? content.products : [],
      businessHours: visible.has("business-hours") ? content.businessHours : [],
      location: visible.has("location") ? content.location : null,
      gamingIds: visible.has("gaming-ids") ? publicGamingIds(content.gamingIds) : [],
      customSections: content.customSections.filter((entry) => customVisible.has(entry.id)),
    },
  };
}

export function isProfileSectionEnabled(profile: Pick<PublicProfile, "sectionsConfig"> | { sectionsConfig?: PublicProfile["sectionsConfig"] }, sectionId: string): boolean {
  const config = profile.sectionsConfig?.version === 1 ? profile.sectionsConfig : createDefaultSectionConfig();
  return config.sections.some((section) => section.id === sectionId && section.enabled);
}

export function matchesOwnerCard(ownerCardId: string | undefined, profileCardId: string | undefined): boolean {
  return Boolean(ownerCardId && profileCardId && ownerCardId === profileCardId);
}
