import { cache } from "react";
import { getCardBySlug } from "@/lib/db/cards";
import { getProfileBySlug } from "@/lib/db/profiles";
import { hasPortfolioProjects, listPortfolioProjects } from "@/lib/db/portfolio";
import { listSocialLinks } from "@/lib/db/social-links";
import { demoProfile } from "@/lib/demo-profile";
import type { PublicProfile } from "@/types/profile";
import { isSocialPlatform } from "@/types/social";
import { PROFILE_STATUS_ICONS, PROFILE_STATUS_TYPES } from "@/types/profile";
import { isProfileSectionEnabled } from "@/lib/profile-sections";
import { listPublicGalleryPreview } from "@/lib/db/gallery";
import { listPublicReviews } from "@/lib/db/reviews";
import { toPublicChristmasMode } from "@/lib/validation/christmas";

/**
 * The profile and its card are read in parallel, and React's request cache shares
 * the result between generateMetadata and the page, so one card view reads them
 * from D1 once instead of twice.
 */
const loadActiveProfileAndCard = cache(async (slug: string) => {
  const [profile, card] = await Promise.all([
    getProfileBySlug(slug).catch(() => null),
    getCardBySlug(slug).catch(() => null),
  ]);
  if (!profile || !card || card.status !== "active" || card.id !== profile.cardId) return null;
  return { profile, card };
});

/** Metadata for /card/[slug]; null when the profile is not public. */
export async function loadPublicProfileMetadata(slug: string) {
  return (await loadActiveProfileAndCard(slug))?.profile ?? null;
}

export async function loadPublicProfilePage(slug: string, options: { includeProjects?: boolean; includeSocials?: boolean; checkProjects?: boolean; includeGallery?: boolean } = {}): Promise<{ profile: PublicProfile; cardId?: string; projectsAvailable: boolean; galleryAvailable: boolean; contactExchangeEnabled: boolean } | null> {
  if (slug === "demo") return { profile: demoProfile, projectsAvailable: (demoProfile.portfolio ?? []).length > 0, galleryAvailable: false, contactExchangeEnabled: false };
  const active = await loadActiveProfileAndCard(slug);
  if (!active) return null;
  const { profile, card } = active;

  const projectsSectionEnabled = profile.sectionsConfig?.version !== 1 || profile.sectionsConfig.sections.some((section) => section.id === "projects" && section.enabled);
  const shouldLoadProjects = projectsSectionEnabled && (options.includeProjects === true || (options.includeProjects !== false && options.checkProjects !== false));
  const gallerySectionEnabled = isProfileSectionEnabled(profile, "gallery");
  const shouldLoadGallery = gallerySectionEnabled && (options.includeGallery === true);
  const reviewsSectionEnabled = isProfileSectionEnabled(profile, "reviews");
  const [socialRows, portfolioRows, projectExists, galleryPreview, reviews] = await Promise.all([
    options.includeSocials === false ? Promise.resolve([]) : listSocialLinks(profile.id),
    shouldLoadProjects ? listPortfolioProjects(profile.id) : Promise.resolve([]),
    shouldLoadProjects ? Promise.resolve(null) : !projectsSectionEnabled || options.checkProjects === false ? Promise.resolve(false) : hasPortfolioProjects(profile.id),
    shouldLoadGallery ? listPublicGalleryPreview(card.id, 100) : Promise.resolve([]),
    // Reviews are optional: a failed read hides them rather than the profile.
    reviewsSectionEnabled ? listPublicReviews(card.id).catch(() => ({ reviews: [], acceptingSubmissions: false })) : Promise.resolve(undefined),
  ]);
  const projectsAvailable = shouldLoadProjects ? portfolioRows.some((project) => project.title.trim()) : Boolean(projectExists);
  const portfolio = portfolioRows.map((project) => ({
    id: project.id,
    title: project.title,
    category: project.category,
    description: project.description,
    projectDate: project.projectDate ?? undefined,
    externalUrl: project.externalUrl ?? undefined,
    featured: project.featured,
    sortOrder: project.sortOrder,
    images: project.images.map((image) => ({ id: image.id, imageUrl: image.imageUrl ?? undefined, alt: image.altText, sortOrder: image.sortOrder, adjustment: image.adjustment })),
    imageUrl: project.images[0]?.imageUrl ?? undefined,
    alt: project.images[0]?.altText,
  }));
  return {
    cardId: card.id,
    projectsAvailable,
    galleryAvailable: gallerySectionEnabled && shouldLoadGallery && galleryPreview.length > 0,
    contactExchangeEnabled: profile.contactExchangeEnabled === true,
    profile: {
      slug: profile.slug,
      name: profile.name,
      title: profile.title,
      business: profile.business,
      identity: profile.identity,
      bio: profile.bio,
      phone: profile.phone,
      email: profile.email,
      industry: profile.industry as PublicProfile["industry"],
      profileImageUrl: profile.profileImageUrl ?? undefined,
      profileImageAdjustment: profile.profileImageAdjustment,
      profilePhotoStyle: profile.profilePhotoStyle,
      profilePhotoShape: profile.profilePhotoShape,
      profilePhotoSoftFade: profile.profilePhotoSoftFade,
      coverImageUrl: profile.coverImageUrl ?? undefined,
      coverImageAdjustment: profile.coverImageAdjustment,
      professionCover: profile.professionCover,
      sectionsConfig: profile.sectionsConfig,
      sectionContent: profile.sectionContent,
      appearanceMode: profile.appearanceMode,
      skills: profile.skills,
      certifications: profile.certifications,
      businessName: profile.businessName,
      businessDescription: profile.businessDescription,
      businessLogoUrl: profile.businessLogoUrl ?? undefined,
      businessWebsite: profile.businessWebsite ?? undefined,
      businessServices: profile.businessServices,
      businessLinks: profile.businessLinks,
      resume: profile.resume ? { fileName: profile.resume.fileName, title: profile.resume.title, isPublic: profile.resume.isPublic } : undefined,
      receivePayments: profile.receivePayments?.enabled ? { enabled: true, methods: profile.receivePayments.methods.filter((method) => method.enabled).map(({ method, imageUrl, bankName }) => ({ method, imageUrl, enabled: true, bankName })) } : undefined,
      christmasWelcome: toPublicChristmasMode(profile.christmas, profile.name, profile.receivePayments?.methods),
      songOnRepeat: profile.songOnRepeat?.enabled && profile.songOnRepeat.title.trim() ? { ...profile.songOnRepeat } : undefined,
      profileStatus: (() => {
        const status = profile.profileStatus;
        if (!status?.enabled || !status.type || !PROFILE_STATUS_TYPES.includes(status.type) || !PROFILE_STATUS_ICONS.includes(status.icon) || !status.text.trim() && status.type !== "song-on-repeat") return undefined;
        if (status.expiresAt && (!Number.isFinite(Date.parse(status.expiresAt)) || Date.parse(status.expiresAt) <= Date.now())) return undefined;
        if (status.type === "song-on-repeat" && !status.music.title.trim()) return undefined;
        return { ...status, changed: false };
      })(),
      socials: socialRows.flatMap((item) => isSocialPlatform(item.platform) ? [{ platform: item.platform, url: item.url, enabled: item.enabled }] : []),
      portfolio,
      galleryPreview,
      reviews,
      cta: profile.ctaLabel && profile.ctaUrl ? { label: profile.ctaLabel, url: profile.ctaUrl } : undefined,
    },
  };
}
