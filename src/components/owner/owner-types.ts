import { clonePortfolioItem } from "../../types/portfolio.ts";
import { DEFAULT_PROFILE_PHOTO_STYLE } from "@/types/profile";
import { DEFAULT_IMAGE_ADJUSTMENT } from "@/types/image-adjustment";
import { normalizeProfileIdentity } from "@/types/profile-identity";
import { createDefaultSectionConfig, createEmptySectionContent, type GamingIdEntry } from "@/types/profile-sections";
import { profileSectionContentSchema } from "@/lib/validation/profile-sections";
import { portfolioProjectSchema } from "@/lib/validation/upload";
import { SOCIAL_PLATFORMS, validateSocialUrl } from "@/types/social";
import type { GalleryAlbum } from "@/types/gallery";
import type { ProfileStatus, PublicPortfolioProject, PublicProfile, PublicSocialLink } from "@/types/profile";
import { cloneChristmasMode, getChristmasAccountNumberError, type ChristmasMode } from "@/types/christmas";

export type GalleryPhotoDraft = { id: string; imageUrl: string; caption?: string; sortOrder?: number; staged?: boolean };
export type GalleryAlbumDraft = Omit<GalleryAlbum, "photos"> & { photos: GalleryPhotoDraft[] };

/**
 * The editor's working copy. toProfileDraft seeds every field it touches, so
 * the ones the stored profile leaves out are still present here.
 */
export type ProfileDraft = Omit<
  PublicProfile,
  | "socials"
  | "portfolio"
  | "profileStatus"
  | "skills"
  | "certifications"
  | "businessName"
  | "businessDescription"
  | "businessWebsite"
  | "businessServices"
  | "businessLinks"
  | "sectionsConfig"
  | "sectionContent"
  | "profileImageAdjustment"
  | "coverImageAdjustment"
  | "profilePhotoStyle"
  | "profilePhotoShape"
  | "profilePhotoSoftFade"
  | "receivePayments"
  | "christmas"
  | "christmasWelcome"
> & {
  ctaEnabled: boolean;
  socials: PublicSocialLink[];
  portfolio: PublicPortfolioProject[];
  profileStatus: ProfileStatus;
  skills: NonNullable<PublicProfile["skills"]>;
  certifications: NonNullable<PublicProfile["certifications"]>;
  businessName: string;
  businessDescription: string;
  businessWebsite: string;
  businessServices: NonNullable<PublicProfile["businessServices"]>;
  businessLinks: NonNullable<PublicProfile["businessLinks"]>;
  sectionsConfig: NonNullable<PublicProfile["sectionsConfig"]>;
  sectionContent: NonNullable<PublicProfile["sectionContent"]>;
  profileImageAdjustment: NonNullable<PublicProfile["profileImageAdjustment"]>;
  coverImageAdjustment: NonNullable<PublicProfile["coverImageAdjustment"]>;
  profilePhotoStyle: NonNullable<PublicProfile["profilePhotoStyle"]>;
  profilePhotoShape: NonNullable<PublicProfile["profilePhotoShape"]>;
  profilePhotoSoftFade: boolean;
  receivePayments: NonNullable<PublicProfile["receivePayments"]>;
  /** Always set by toProfileDraft; optional so drafts built elsewhere stay valid. */
  christmas?: ChristmasMode;
  gallery: GalleryAlbumDraft[];
};

export type FieldErrors = Partial<
  Record<
    | "name"
    | "title"
    | "business"
    | "phone"
    | "email"
    | "ctaLabel"
    | "ctaUrl"
    | "expertise"
    | "businessDetails"
    | "content"
    | "contentSection"
    | "portfolio"
    | "christmas",
    string
  >
> & {
  socials?: Record<string, string>;
};

export type EditorSectionId =
  | "profile"
  | "appearance"
  | "content"
  | "christmas"
  | "socials-contact"
  | "privacy-security"
  | "nfc-card"
  | "help-support";

export type EditorDestination = { category?: EditorSectionId; contentId?: string };

export type EditorStatusTone = "success" | "warning" | "error";
export type EditorStatus = { tone: EditorStatusTone; message: string };
export const EDITOR_SECTIONS: ReadonlyArray<{ id: EditorSectionId; label: string }> = [
    { id: "profile", label: "Profile" },
    { id: "appearance", label: "Appearance" },
    { id: "content", label: "Content" },
    { id: "christmas", label: "Christmas Mode" },
    { id: "socials-contact", label: "Contact & Socials" },
    { id: "privacy-security", label: "Account & Privacy" },
    { id: "nfc-card", label: "Your Card" },
    { id: "help-support", label: "Help" }
];
const LEGACY_EDITOR_DESTINATIONS: Record<string, EditorDestination> = {
    profile: { category: "profile" },
    photos: { category: "profile" },
    contact: { category: "socials-contact" },
    socials: { category: "socials-contact" },
    portfolio: { category: "content", contentId: "projects" },
    expertise: { category: "content", contentId: "skills" },
    business: { category: "content", contentId: "work-services" },
    resume: { category: "content", contentId: "resume-cv" },
    services: { category: "content", contentId: "booking" },
    sections: { category: "content" },
    appearance: { category: "appearance" },
    account: { category: "privacy-security" }
};
export function resolveEditorDestination(value: string | undefined): EditorDestination {
    if (!value) return {};
    if (EDITOR_SECTIONS.some((section) => section.id === value)) return { category: value as EditorSectionId };
    return LEGACY_EDITOR_DESTINATIONS[value] ?? {};
}
export function getOwnerPublicCardPath(slug: string): string {
    return `/card/${encodeURIComponent(slug)}`;
}
/** Serialize only owner-editable status fields; expiration is always server-owned. */ export function buildProfileStatusSavePayload(status: ProfileStatus) {
    return { enabled: status.enabled, type: status.type, text: status.text, icon: status.icon, duration: status.duration, changed: status.changed, music: { ...status.music } };
}
export function getNextEditorSection(current: EditorSectionId, direction: number): EditorSectionId {
    const currentIndex = EDITOR_SECTIONS.findIndex((section) => section.id === current);
    const nextIndex = (currentIndex + direction + EDITOR_SECTIONS.length) % EDITOR_SECTIONS.length;
    return EDITOR_SECTIONS[nextIndex].id;
}
export function getEditorStatus(tone: EditorStatusTone, message: string): EditorStatus {
    return { tone, message };
}
export function toProfileDraft(profile: PublicProfile, gallery: GalleryAlbumDraft[] = []): ProfileDraft {
    return {
        ...profile,
        socials: SOCIAL_PLATFORMS.map((platform) => {
            const saved = (profile.socials ?? []).find((social) => social.platform === platform);
            return saved ? { ...saved } : { platform, url: "", enabled: false };
        }),
        portfolio: (profile.portfolio ?? []).map(clonePortfolioItem),
        cta: profile.cta ? { ...profile.cta } : { label: "Book a Consultation", url: "" },
        profileImageAdjustment: { ...profile.profileImageAdjustment ?? DEFAULT_IMAGE_ADJUSTMENT },
        profilePhotoStyle: profile.profilePhotoStyle ?? DEFAULT_PROFILE_PHOTO_STYLE,
        profilePhotoShape: profile.profilePhotoShape ?? (profile.profilePhotoStyle === "rounded-square" ? "square" : "circle"),
        profilePhotoSoftFade: profile.profilePhotoSoftFade ?? profile.profilePhotoStyle === "soft-fade",
        coverImageAdjustment: { ...profile.coverImageAdjustment ?? DEFAULT_IMAGE_ADJUSTMENT },
        professionCover: profile.professionCover ? { ...profile.professionCover } : null,
        sectionsConfig: profile.sectionsConfig ? { version: 1, sections: profile.sectionsConfig.sections.map((section: any) => ({ ...section })) } : createDefaultSectionConfig(),
        sectionContent: profile.sectionContent ? {
            version: 1,
            experience: profile.sectionContent.experience.map((item: any) => ({ ...item })),
            education: profile.sectionContent.education.map((item: any) => ({ ...item })),
            highlights: profile.sectionContent.highlights.map((item: any) => ({ ...item })),
            achievements: profile.sectionContent.achievements.map((item: any) => ({ ...item })),
            testimonials: profile.sectionContent.testimonials.map((item: any) => ({ ...item })),
            products: profile.sectionContent.products.map((item: any) => ({ ...item })),
            businessHours: profile.sectionContent.businessHours.map((item: any) => ({ ...item })),
            location: profile.sectionContent.location ? { ...profile.sectionContent.location } : null,
            gamingIds: (profile.sectionContent.gamingIds ?? []).map((item: GamingIdEntry) => ({ ...item })),
            customSections: profile.sectionContent.customSections.map((item: any) => ({ ...item, links: item.links.map((link: any) => ({ ...link })) }))
        } : createEmptySectionContent(),
        ctaEnabled: Boolean(profile.cta),
        identity: normalizeProfileIdentity(profile.identity),
        skills: profile.skills ?? [],
        certifications: profile.certifications ?? [],
        businessName: profile.businessName ?? "",
        businessDescription: profile.businessDescription ?? "",
        businessWebsite: profile.businessWebsite ?? "",
        businessServices: profile.businessServices ?? [],
        businessLinks: profile.businessLinks ?? [],
        resume: profile.resume ? { ...profile.resume, storageKey: "" } : undefined,
        christmas: cloneChristmasMode(profile.christmas),
        receivePayments: profile.receivePayments ? { enabled: profile.receivePayments.enabled, methods: profile.receivePayments.methods.map((method: any) => ({ ...method, storageKey: "storageKey" in method && typeof method.storageKey === "string" ? method.storageKey : "" })) } : { enabled: false, methods: [] },
        profileStatus: profile.profileStatus ? { ...profile.profileStatus, music: { ...profile.profileStatus.music } } : { enabled: false, type: null, text: "", icon: "briefcase", duration: "24-hours", expiresAt: null, changed: false, music: profile.songOnRepeat ? { ...profile.songOnRepeat } : { enabled: false, title: "", artist: "", url: "" } },
        gallery: gallery.map((album) => ({ ...album, photos: album.photos.map((photo: any) => ({ ...photo })) }))
    };
}
export function cloneProfileDraft(draft: ProfileDraft): ProfileDraft {
    return toProfileDraft(draft, draft.gallery);
}
export function validateUrl(value: string): string | undefined {
    if (!value.trim()) return "Add a destination URL.";
    try {
        const url = new URL(value);
        if (url.protocol !== "https:" && url.protocol !== "http:") {
            return "Use an http:// or https:// URL.";
        }
    } catch  {
        return "Enter a valid URL, including https://.";
    }
    return undefined;
}
/**
 * Postel's law: accept a web address typed without https:// (calendly.com/me,
 * www.shop.ph) and add it, so the owner is not stopped by a missing prefix.
 * Anything that already has a scheme, or does not look like a web address, is
 * returned trimmed and otherwise untouched for the normal checks to judge.
 */
export function normalizeWebAddress(value: string): string {
    const trimmed = value.trim();
    if (!trimmed || /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) || /^(?:mailto|tel|sms):/i.test(trimmed)) return trimmed;
    if (trimmed.startsWith("//")) return `https:${trimmed}`;
    if (/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/i.test(trimmed)) return `https://${trimmed}`;
    return trimmed;
}

/** Cleans what the owner typed before checking and saving: stray spaces and missing https://. */
export function normalizeDraftInput(draft: ProfileDraft): ProfileDraft {
    const email = draft.email.trim();
    const phone = draft.phone.trim();
    const ctaUrl = draft.cta ? normalizeWebAddress(draft.cta.url) : "";
    const businessWebsite = normalizeWebAddress(draft.businessWebsite);
    const businessLinks = draft.businessLinks.map((link) => {
        const url = normalizeWebAddress(link.url);
        return url === link.url ? link : { ...link, url };
    });
    const linksChanged = businessLinks.some((link, index) => link !== draft.businessLinks[index]);
    if (email === draft.email && phone === draft.phone && (!draft.cta || ctaUrl === draft.cta.url) && businessWebsite === draft.businessWebsite && !linksChanged) return draft;
    return { ...draft, email, phone, cta: draft.cta ? { ...draft.cta, url: ctaUrl } : draft.cta, businessWebsite, businessLinks: linksChanged ? businessLinks : draft.businessLinks };
}
export function validateDraft(draft: ProfileDraft): FieldErrors {
    const errors: FieldErrors = {};
    if (!draft.phone.trim()) errors.phone = "Add a phone number.";
    if (!draft.email.trim() || !/^\S+@\S+\.\S+$/.test(draft.email.trim())) {
        errors.email = "Enter a valid email address.";
    }
    if (draft.ctaEnabled) {
        if (!draft.cta?.label.trim()) errors.ctaLabel = "Add button text.";
        const ctaUrlError = validateUrl(draft.cta?.url ?? "");
        if (ctaUrlError) errors.ctaUrl = ctaUrlError;
    }
    if (draft.skills.some((skill: any) => !skill.name.trim()) || draft.certifications.some((certification: any) => !certification.title.trim() || !certification.issuer.trim())) {
        errors.expertise = "Complete or remove each skill and certification before saving.";
    }
    if (draft.businessWebsite.trim() && validateUrl(draft.businessWebsite) || draft.businessServices.some((service: any) => !service.title.trim()) || draft.businessLinks.some((link: any) => !link.label.trim() || Boolean(validateUrl(link.url)))) {
        errors.businessDetails = "Complete or remove each business link or offering, and use valid http:// or https:// URLs.";
    }
    const sectionContentResult = profileSectionContentSchema.safeParse(draft.sectionContent);
    if (!sectionContentResult.success) {
        const issue = sectionContentResult.error.issues[0];
        const [collection, index, field] = issue?.path ?? [];
        errors.contentSection = collection === "customSections" && typeof index === "number" ? draft.sectionContent.customSections[index]?.id : collection === "gamingIds" ? "gaming-ids" : typeof collection === "string" ? collection : undefined;
        const sectionNames = { experience: "Experience", education: "Education", highlights: "Highlights", achievements: "Achievements", testimonials: "Testimonials", products: "Products", businessHours: "Business hours", location: "Location", gamingIds: "Gaming IDs", customSections: "Custom section" };
        const fieldNames = { position: "position", company: "company", school: "school", program: "course or program", startDate: "start month", endDate: "end month", title: "title", name: "name", text: "testimonial", url: "web link", label: "link name", opens: "opening time", closes: "closing time", address: "address or map link", mapUrl: "map link", game: "game name", uid: "player ID or UID", username: "username" };
        const fieldName = typeof field === "string" ? fieldNames[field as keyof typeof fieldNames] : undefined;
        const detail = issue?.message.includes("End date must") ? "Choose an end month after the start month." : issue?.message.includes("Current positions") ? "Clear the end month or turn on “Current position.”" : issue?.message.includes("Add an address") ? "Add an address or a map link." : issue?.message.includes("Open days") ? "Choose an opening and closing time, with closing later than opening." : issue?.message.includes("single line") ? `Keep the ${fieldName ?? "text"} on one line.` : fieldName === "web link" || fieldName === "map link" ? "Enter a full web address starting with https://." : fieldName ? `Add ${/^[aeiou]/i.test(fieldName) ? "an" : "a"} ${fieldName} to continue.` : "Check the details in this section and try again.";
        errors.content = `${sectionNames[String(collection) as keyof typeof sectionNames] ?? "This section"}: ${detail}`;
    }
    if (draft.portfolio.length > 30 || draft.portfolio.some((project: any) => !portfolioProjectSchema.safeParse({ title: project.title, category: project.category || "General", description: project.description ?? "", projectDate: project.projectDate ?? "", externalUrl: project.externalUrl ?? "", featured: Boolean(project.featured), sortOrder: project.sortOrder ?? 0 }).success)) errors.portfolio = "Complete each project title and use valid dates and http:// or https:// project links.";
    const christmasError = getChristmasDraftError(draft.christmas);
    if (christmasError) errors.christmas = christmasError;
    const socialErrors: Record<string, string> = {};
    draft.socials.forEach((social: any) => {
        if (social.enabled || social.url.trim()) {
            const error = validateSocialUrl(social.platform, social.url);
            if (error) socialErrors[social.platform] = error;
        }
    });
    if (Object.keys(socialErrors).length) errors.socials = socialErrors;
    return errors;
}

/** First problem in the Christmas mode settings, in words the owner can act on. */
export function getChristmasDraftError(christmas: ChristmasMode | undefined): string | undefined {
    if (!christmas) return undefined;
    for (const [index, account] of christmas.accounts.entries()) {
        const position = christmas.accounts.length > 1 ? `Gift account ${index + 1}: ` : "Gift account: ";
        if (account.type === "bank" && !account.bankName.trim()) return `${position}add the bank name.`;
        const numberError = getChristmasAccountNumberError(account.type, account.accountNumber);
        if (numberError) return `${position}${numberError.charAt(0).toLowerCase()}${numberError.slice(1)}`;
    }
    return undefined;
}
