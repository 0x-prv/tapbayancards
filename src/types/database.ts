import type { ChristmasMode } from "./christmas.ts";
import type { ImageAdjustment } from "./image-adjustment.ts";
import type { ProfessionCoverSettings } from "./profession-cover.ts";
import type { ProfileSectionsConfig, ProfileSectionContent } from "./profile-sections.ts";
import type { ProfileIdentity } from "./profile-identity.ts";
import type {
  AppearanceMode,
  ProfileBusinessLink,
  ProfileBusinessService,
  ProfileCertification,
  ProfilePhotoShape,
  ProfilePhotoStyle,
  ProfileSkill,
  ProfileSongOnRepeat,
  ProfileStatus,
  ReceivePayments,
  StoredProfileResume,
} from "./profile.ts";

export type DatabaseTimestamp = string;

export type AdminRole = "admin" | "super_admin";
export type AuditActorType = "admin" | "owner" | "system";

export type CardRecord = {
  id: string;
  cardCode: string;
  publicSlug: string | null;
  industry: string;
  status: "active" | "unclaimed" | "revoked";
  label: string | null;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
  claimedAt: DatabaseTimestamp | null;
  revokedAt: DatabaseTimestamp | null;
  ownerAssigned?: boolean;
  ownerName?: string | null;
};

export type CardDirectoryRecord = CardRecord & {
  ownerAssigned: boolean;
  ownerName: string | null;
};

export type ProvisionedCard = {
  card: CardRecord;
  publicUrl: string;
  nfcUrl: string;
  nfcUrlBytes: number;
};

export type AdminUserRecord = {
  id: string;
  username: string | null;
  email: string;
  passwordHash: string;
  role: AdminRole;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
  disabledAt: DatabaseTimestamp | null;
};

export type AdminSessionRecord = {
  id: string;
  adminUserId: string;
  tokenHash: string;
  expiresAt: DatabaseTimestamp;
  createdAt: DatabaseTimestamp;
  revokedAt: DatabaseTimestamp | null;
};

export type OwnerCredentialRecord = {
  id: string;
  cardId: string;
  credentialHash: string;
  claimTokenHash: string | null;
  claimExpiresAt: DatabaseTimestamp | null;
  claimedAt: DatabaseTimestamp | null;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
};

// Camel-case profile record used across the app, mapped from the raw D1 row.
// Every column is present; absent values are null rather than undefined.
export type ProfileRecord = {
  id: string;
  cardId: string;
  slug: string;
  name: string;
  title: string;
  business: string;
  /** Read from section_content_json; absent on records built outside the database layer. */
  identity?: ProfileIdentity;
  bio: string;
  phone: string;
  email: string;
  // Stored as a free-form column; callers narrow it with isIndustryId.
  industry: string;
  profileImageUrl: string | null;
  profileImageAdjustment: ImageAdjustment;
  profilePhotoStyle: ProfilePhotoStyle;
  profilePhotoShape?: ProfilePhotoShape;
  profilePhotoSoftFade?: boolean;
  coverImageUrl: string | null;
  coverImageAdjustment: ImageAdjustment;
  professionCover: ProfessionCoverSettings | null;
  appearanceMode: AppearanceMode;
  sectionsConfig: ProfileSectionsConfig;
  sectionContent: ProfileSectionContent;
  skills: ProfileSkill[];
  certifications: ProfileCertification[];
  businessName: string | null;
  businessDescription: string | null;
  businessLogoUrl: string | null;
  businessWebsite: string | null;
  businessServices: ProfileBusinessService[];
  businessLinks: ProfileBusinessLink[];
  resume: StoredProfileResume | null;
  receivePayments?: ReceivePayments;
  christmas?: ChristmasMode;
  contactExchangeEnabled?: boolean;
  songOnRepeat?: ProfileSongOnRepeat;
  profileStatus?: ProfileStatus;
  ctaLabel: string | null;
  ctaUrl: string | null;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
};

export type PortfolioProjectImageRecord = {
  id: string;
  projectId: string;
  storageKey: string;
  imageUrl: string | null;
  altText: string;
  sortOrder: number;
  adjustment: ImageAdjustment;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
};

export type PortfolioProjectRecord = {
  id: string;
  profileId: string;
  title: string;
  category: string;
  description: string;
  projectDate: string | null;
  externalUrl: string | null;
  featured: boolean;
  sortOrder: number;
  images: PortfolioProjectImageRecord[];
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
};

export type SocialLinkRecord = {
  id: string;
  profileId: string;
  platform: string;
  url: string;
  enabled: boolean;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
};

export type PortfolioImageRecord = {
  id: string;
  profileId: string;
  storageKey: string;
  imageUrl: string | null;
  title: string;
  altText: string;
  sortOrder: number;
  adjustment: ImageAdjustment;
  createdAt: DatabaseTimestamp;
  updatedAt: DatabaseTimestamp;
};

export type AuditLogRecord = {
  id: string;
  actorType: AuditActorType;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadataJson: string | null;
  createdAt: DatabaseTimestamp;
};
