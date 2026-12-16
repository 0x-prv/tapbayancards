import type { ChristmasMode, PublicChristmasMode } from "./christmas.ts";
import type { IndustryId } from "./theme.ts";
import type { SocialPlatform } from "./social.ts";
import type { ImageAdjustment } from "./image-adjustment.ts";
import type { ProfessionCoverSettings } from "./profession-cover.ts";
import type { ProfileSectionsConfig, ProfileSectionContent } from "./profile-sections.ts";
import type { GalleryPreviewPhoto } from "./gallery.ts";
import type { ProfileIdentity } from "./profile-identity.ts";
import type { PublicReviewsData } from "./reviews.ts";

// ---------- Enumerations ----------

export const PROFILE_PHOTO_STYLES = ["soft-fade", "classic-circle", "rounded-square"] as const;
export type ProfilePhotoStyle = (typeof PROFILE_PHOTO_STYLES)[number];
export const DEFAULT_PROFILE_PHOTO_STYLE: ProfilePhotoStyle = "classic-circle";
/** Profiles created through the portfolio-first flow default to the softer treatment. */
export const NEW_PORTFOLIO_PROFILE_PHOTO_STYLE: ProfilePhotoStyle = "soft-fade";
export type ProfilePhotoShape = "circle" | "square";

export function normalizeProfilePhotoStyle(value: unknown): ProfilePhotoStyle {
  return (PROFILE_PHOTO_STYLES as readonly unknown[]).includes(value) ? (value as ProfilePhotoStyle) : DEFAULT_PROFILE_PHOTO_STYLE;
}

export const APPEARANCE_MODES = ["light", "dark"] as const;
export type AppearanceMode = (typeof APPEARANCE_MODES)[number];

export const PROFILE_STATUS_TYPES = [
  "at-work",
  "available-for-work",
  "open-for-projects",
  "in-a-meeting",
  "away",
  "traveling",
  "on-a-break",
  "at-the-gym",
  "sleeping",
  "song-on-repeat",
  "custom",
] as const;
export type ProfileStatusType = (typeof PROFILE_STATUS_TYPES)[number];

export const PROFILE_STATUS_ICONS = [
  "briefcase",
  "circle-check",
  "laptop",
  "calendar",
  "moon",
  "plane",
  "coffee",
  "dumbbell",
  "bed",
  "headphones",
  "message-circle",
  "heart",
  "camera",
  "graduation-cap",
  "home",
  "clock",
  "star",
  "smile",
] as const;
export type ProfileStatusIcon = (typeof PROFILE_STATUS_ICONS)[number];

export const PROFILE_STATUS_DURATIONS = ["1-hour", "8-hours", "24-hours", "7-days", "until-removed"] as const;
export type ProfileStatusDuration = (typeof PROFILE_STATUS_DURATIONS)[number];

export const PAYMENT_METHODS = ["gcash", "maya", "bank-transfer", "qr-ph"] as const;
export type PaymentMethodId = (typeof PAYMENT_METHODS)[number];

// ---------- Nested records ----------

export interface ProfileSongOnRepeat {
  enabled: boolean;
  title: string;
  artist: string;
  url: string;
}

export interface ProfileStatus {
  enabled: boolean;
  type: ProfileStatusType | null;
  text: string;
  icon: ProfileStatusIcon;
  duration: ProfileStatusDuration;
  /** Server-owned: recomputed from `duration` on every save. */
  expiresAt: string | null;
  changed: boolean;
  music: ProfileSongOnRepeat;
}

export interface ProfileSkill {
  id?: string;
  name: string;
  proficiency?: string;
  specialization?: string;
}

export interface ProfileCertification {
  id?: string;
  title: string;
  issuer: string;
  year?: number;
}

export interface ProfileBusinessService {
  id?: string;
  title: string;
  description: string;
  price?: string;
}

export interface ProfileBusinessLink {
  id?: string;
  label: string;
  url: string;
}

export interface ProfileCta {
  label: string;
  url: string;
}

export interface StoredProfileResume {
  storageKey: string;
  fileName: string;
  title: string;
  isPublic: boolean;
}

/** A resume that crossed the public boundary keeps no storage key. */
export interface PublicProfileResume {
  fileName: string;
  title: string;
  isPublic: boolean;
  storageKey?: string;
}

export type ProfileResume = PublicProfileResume;

export interface ReceivePaymentsMethod {
  method: PaymentMethodId;
  storageKey?: string;
  imageUrl: string;
  enabled: boolean;
  bankName?: string;
}

/** A configured payment method as the public profile exposes it. */
export type PublicPaymentMethod = ReceivePaymentsMethod;

export interface ReceivePayments {
  enabled: boolean;
  methods: ReceivePaymentsMethod[];
}

export interface PublicSocialLink {
  platform: SocialPlatform;
  url: string;
  enabled: boolean;
}

export interface PublicPortfolioImage {
  id: string;
  /** Present while the owner is editing; stripped at the public boundary. */
  storageKey?: string;
  imageUrl?: string;
  alt: string;
  sortOrder?: number;
  adjustment?: ImageAdjustment;
}

export interface PublicPortfolioProject {
  id: string;
  title: string;
  category?: string;
  description?: string;
  projectDate?: string;
  externalUrl?: string;
  featured?: boolean;
  sortOrder?: number;
  images?: PublicPortfolioImage[];
  // Legacy single-image projects carry the image inline.
  imageUrl?: string;
  alt?: string;
}

// ---------- Profile shapes ----------

/**
 * The display shape consumed by public pages and components. Optional fields
 * accept null (straight from the database) or undefined (omitted by a
 * serializer), so a ProfileRecord flows in wherever a PublicProfile is wanted.
 */
export interface PublicProfile {
  slug: string;
  name: string;
  title: string;
  business: string;
  /** Professional or student identity; absent on legacy data means professional. */
  identity?: ProfileIdentity | null;
  bio: string;
  phone: string;
  email: string;
  industry: IndustryId;
  id?: string;
  cardId?: string;
  profileImageUrl?: string | null;
  profileImageAdjustment?: ImageAdjustment;
  profilePhotoStyle?: ProfilePhotoStyle;
  profilePhotoShape?: ProfilePhotoShape;
  profilePhotoSoftFade?: boolean;
  coverImageUrl?: string | null;
  coverImageAdjustment?: ImageAdjustment;
  professionCover?: ProfessionCoverSettings | null;
  appearanceMode?: AppearanceMode;
  sectionsConfig?: ProfileSectionsConfig;
  sectionContent?: ProfileSectionContent;
  songOnRepeat?: ProfileSongOnRepeat | null;
  profileStatus?: ProfileStatus | null;
  skills?: ProfileSkill[];
  certifications?: ProfileCertification[];
  businessName?: string | null;
  businessDescription?: string | null;
  businessLogoUrl?: string | null;
  businessWebsite?: string | null;
  businessServices?: ProfileBusinessService[];
  businessLinks?: ProfileBusinessLink[];
  resume?: PublicProfileResume | null;
  receivePayments?: ReceivePayments | null;
  /** Owner-editable Christmas mode settings (Manage only; never sent to visitors). */
  christmas?: ChristmasMode | null;
  /** The Christmas welcome page as visitors see it; present only while Christmas mode is on. */
  christmasWelcome?: PublicChristmasMode;
  contactExchangeEnabled?: boolean;
  cta?: ProfileCta | null;
  socials?: PublicSocialLink[];
  portfolio?: PublicPortfolioProject[];
  galleryPreview?: GalleryPreviewPhoto[];
  /** Approved reviews only; loaded when the Reviews section is enabled. */
  reviews?: PublicReviewsData;
  createdAt?: string;
  updatedAt?: string;
}
