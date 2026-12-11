import type { D1Database } from "@cloudflare/workers-types";
import { getCardById, getCardBySlug } from "./cards.ts";
import { getProfileById, getProfileBySlug } from "./profiles.ts";
import { listPortfolioProjects } from "./portfolio.ts";
import { listSocialLinks } from "./social-links.ts";
import type { ProfileRecord, PortfolioProjectRecord, SocialLinkRecord } from "../../types/database.ts";
import { isSocialPlatform, normalizeSocialUrl } from "../../types/social.ts";
import { normalizeProfilePhotoStyle } from "../../types/profile.ts";
import { isProfessionCoverId, isProfessionCoverMode, normalizeAccentColor } from "../../types/profession-cover.ts";
import { filterPublicProfileSections } from "@/lib/profile-sections";
import type { PublicProfile, PublicSocialLink } from "@/types/profile";
import { PROFILE_STATUS_ICONS, PROFILE_STATUS_TYPES } from "@/types/profile";
import { listPublicGalleryPreview } from "./gallery.ts";
import { isProfileSectionEnabled } from "@/lib/profile-sections";
import type { GalleryPreviewPhoto } from "@/types/gallery";

export type LivePublicProfile = { profile: ProfileRecord; socialLinks: SocialLinkRecord[]; portfolio: PortfolioProjectRecord[]; galleryPreview?: GalleryPreviewPhoto[] };

export function serializeLivePublicProfile(value: LivePublicProfile) {
  const publicSocialLinks = value.socialLinks.flatMap((link): PublicSocialLink[] => {
    if (!link.enabled || !isSocialPlatform(link.platform)) return [];
    if (link.platform === "viber") {
      // Viber is an app link (viber://chat?number=…), not a web page.
      const url = normalizeSocialUrl("viber", link.url);
      return url ? [{ platform: link.platform, url, enabled: true }] : [];
    }
    try {
      const url = new URL(link.url);
      if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname) return [];
    } catch {
      return [];
    }
    return [{ platform: link.platform, url: link.url, enabled: true }];
  });

  const publicProfile = filterPublicProfileSections({
    slug: value.profile.slug, name: value.profile.name, title: value.profile.title, business: value.profile.business, identity: value.profile.identity, bio: value.profile.bio,
    phone: value.profile.phone, email: value.profile.email, industry: value.profile.industry as PublicProfile["industry"],
    profileImageUrl: value.profile.profileImageUrl ?? undefined, profileImageAdjustment: value.profile.profileImageAdjustment, profilePhotoStyle: normalizeProfilePhotoStyle(value.profile.profilePhotoStyle), profilePhotoShape: value.profile.profilePhotoShape, profilePhotoSoftFade: value.profile.profilePhotoSoftFade,
    coverImageUrl: value.profile.coverImageUrl ?? undefined, coverImageAdjustment: value.profile.coverImageAdjustment, professionCover: value.profile.professionCover,
    appearanceMode: value.profile.appearanceMode, socials: publicSocialLinks, portfolio: value.portfolio.map((project) => ({ id: project.id, title: project.title, category: project.category, description: project.description, projectDate: project.projectDate ?? undefined, externalUrl: project.externalUrl ?? undefined, featured: project.featured, sortOrder: project.sortOrder, images: project.images.map(({ id, imageUrl, altText, sortOrder, adjustment }) => ({ id, imageUrl: imageUrl ?? undefined, alt: altText, sortOrder, adjustment })) })),
    cta: value.profile.ctaLabel && value.profile.ctaUrl ? { label: value.profile.ctaLabel, url: value.profile.ctaUrl } : undefined,
    skills: value.profile.skills, certifications: value.profile.certifications, businessName: value.profile.businessName, businessDescription: value.profile.businessDescription,
    businessLogoUrl: value.profile.businessLogoUrl ?? undefined, businessWebsite: value.profile.businessWebsite ?? undefined, businessServices: value.profile.businessServices,
    businessLinks: value.profile.businessLinks, resume: value.profile.resume ? { fileName: value.profile.resume.fileName, title: value.profile.resume.title, isPublic: value.profile.resume.isPublic } : undefined,
    receivePayments: value.profile.receivePayments?.enabled ? { enabled: true, methods: value.profile.receivePayments.methods.filter((method) => method.enabled).map(({ method, imageUrl, bankName }) => ({ method, imageUrl, enabled: true, bankName })) } : { enabled: false, methods: [] },
    songOnRepeat: value.profile.songOnRepeat?.enabled && value.profile.songOnRepeat.title.trim() ? { ...value.profile.songOnRepeat } : undefined,
    profileStatus: (() => {
      const status = value.profile.profileStatus;
      if (!status?.enabled || !status.type || !PROFILE_STATUS_TYPES.includes(status.type) || !PROFILE_STATUS_ICONS.includes(status.icon) || !status.text.trim() && status.type !== "song-on-repeat") return undefined;
      if (status.expiresAt && (!Number.isFinite(Date.parse(status.expiresAt)) || Date.parse(status.expiresAt) <= Date.now())) return undefined;
      if (status.type === "song-on-repeat" && !status.music.title.trim()) return undefined;
      return { ...status, changed: false };
    })(),
    sectionsConfig: value.profile.sectionsConfig, sectionContent: value.profile.sectionContent, galleryPreview: value.galleryPreview ?? [],
  });

  return {
    profile: {
      id: value.profile.id,
      slug: publicProfile.slug,
      name: publicProfile.name,
      title: publicProfile.title,
      business: publicProfile.business,
      identity: publicProfile.identity,
      bio: publicProfile.bio,
      phone: publicProfile.phone,
      email: publicProfile.email,
      industry: publicProfile.industry,
      profileImageUrl: publicProfile.profileImageUrl,
      coverImageUrl: publicProfile.coverImageUrl,
      profileImageAdjustment: publicProfile.profileImageAdjustment,
      profilePhotoStyle: publicProfile.profilePhotoStyle,
      profilePhotoShape: publicProfile.profilePhotoShape,
      profilePhotoSoftFade: publicProfile.profilePhotoSoftFade,
      coverImageAdjustment: publicProfile.coverImageAdjustment,
      professionCover: value.profile.professionCover && isProfessionCoverMode(value.profile.professionCover.mode) && isProfessionCoverId(value.profile.professionCover.profession) ? { mode: value.profile.professionCover.mode, profession: value.profile.professionCover.profession, label: typeof value.profile.professionCover.label === "string" && value.profile.professionCover.label.length <= 80 ? value.profile.professionCover.label : null, accentColor: normalizeAccentColor(value.profile.professionCover.accentColor), animationEnabled: value.profile.professionCover.animationEnabled === true } : null,
      sectionsConfig: publicProfile.sectionsConfig,
      sectionContent: publicProfile.sectionContent,
      appearanceMode: publicProfile.appearanceMode,
      skills: publicProfile.skills,
      certifications: publicProfile.certifications,
      businessName: publicProfile.businessName,
      businessDescription: publicProfile.businessDescription,
      businessLogoUrl: publicProfile.businessLogoUrl,
      businessWebsite: publicProfile.businessWebsite,
      businessServices: publicProfile.businessServices,
      businessLinks: publicProfile.businessLinks,
      resume: publicProfile.resume?.isPublic ? { fileName: publicProfile.resume.fileName, title: publicProfile.resume.title, isPublic: true } : null,
      receivePayments: publicProfile.receivePayments?.enabled ? publicProfile.receivePayments : { enabled: false, methods: [] },
      songOnRepeat: publicProfile.songOnRepeat,
      profileStatus: publicProfile.profileStatus,
      ctaLabel: publicProfile.cta?.label ?? null,
      ctaUrl: publicProfile.cta?.url ?? null,
      updatedAt: value.profile.updatedAt,
      galleryPreview: publicProfile.galleryPreview,
    },
    socialLinks: publicSocialLinks,
  portfolio: publicProfile.portfolio ?? [],
  };
}

export async function getLivePublicProfileBySlug(slug: string, database?: D1Database): Promise<LivePublicProfile | null> {
  const profile = await getProfileBySlug(slug, database);
  if (!profile) return null;
  const card = await getCardBySlug(slug, database);
  if (!card || card.status !== "active" || card.id !== profile.cardId) return null;
  const [socialLinks, portfolio, galleryPreview] = await Promise.all([listSocialLinks(profile.id, database), listPortfolioProjects(profile.id, database), isProfileSectionEnabled(profile, "gallery") ? listPublicGalleryPreview(profile.cardId, 100, database) : Promise.resolve([])]);
  return { profile, socialLinks, portfolio, galleryPreview };
}

export async function getLivePublicProfileById(id: string, database?: D1Database): Promise<LivePublicProfile | null> {
  const profile = await getProfileById(id, database);
  if (!profile) return null;
  const card = await getCardById(profile.cardId, database);
  if (!card || card.status !== "active") return null;
  const [socialLinks, portfolio, galleryPreview] = await Promise.all([listSocialLinks(profile.id, database), listPortfolioProjects(profile.id, database), isProfileSectionEnabled(profile, "gallery") ? listPublicGalleryPreview(profile.cardId, 100, database) : Promise.resolve([])]);
  return { profile, socialLinks, portfolio, galleryPreview };
}
