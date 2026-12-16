import type { D1Database } from "@cloudflare/workers-types";
import type { PortfolioProjectRecord, ProfileRecord } from "../../types/database.ts";
import type { ProfileFieldsInput } from "../validation/profile.ts";
import { requireDatabase, newDatabaseId } from "./client.ts";
import { calculateProfileStatusExpiry } from "../validation/profile.ts";
import { readStoredChristmasMode, serializeChristmasMode } from "../validation/christmas.ts";
import type { SocialLinkInput } from "../validation/social.ts";
import { socialStatements, listSocialLinks } from "./social-links.ts";
import {
  DEFAULT_PROFILE_PHOTO_STYLE,
  normalizeProfilePhotoStyle,
  PROFILE_STATUS_DURATIONS,
  PROFILE_STATUS_ICONS,
  PROFILE_STATUS_TYPES,
} from "../../types/profile.ts";
import { isProfessionCoverId, isProfessionCoverMode, normalizeAccentColor } from "../../types/profession-cover.ts";
import { DEFAULT_IMAGE_ADJUSTMENT, parseImageAdjustmentJson } from "@/types/image-adjustment";
import { profileSectionContentSchema, profileSectionsConfigSchema } from "../validation/profile-sections.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "../../types/profile-sections.ts";
import { normalizeProfileIdentity, type ProfileIdentity } from "../../types/profile-identity.ts";
import { mediaUrlForKey, parseMediaKey, parseOwnedProfileMediaUrl } from "@/lib/storage/r2";
import { listOwnerGallery, galleryWriteStatements } from "./gallery.ts";

// Raw D1 row: snake_case columns, JSON stored as TEXT, booleans as 0/1.
type ProfileRow = Record<string, any>;

function parseJsonArray<T>(value: string | null | undefined): T[] {
  try {
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseVersionedJson<T>(value: string | null | undefined, parse: (value: unknown) => T | undefined, fallback: () => T): T {
  if (!value) return fallback();
  try {
    return parse(JSON.parse(value)) ?? fallback();
  } catch {
    return fallback();
  }
}

// The profile type and student fields live in their own nullable column,
// identity_json. NULL (profiles saved before it existed) or unreadable JSON
// reads as a Professional profile with empty student fields.
function readStoredIdentity(value: string | null | undefined): ProfileIdentity {
  try {
    return normalizeProfileIdentity(value ? JSON.parse(value) : undefined);
  } catch {
    return normalizeProfileIdentity(undefined);
  }
}

function serializeIdentity(identity: ProfileIdentity | undefined): string {
  return JSON.stringify(normalizeProfileIdentity(identity));
}

// A save without section content keeps what is stored. A save whose content
// omits gamingIds (an editor that predates Gaming IDs) keeps the stored list.
function mergeSectionContent(input: ProfileFieldsInput["sectionContent"], existing: ProfileRecord["sectionContent"] | undefined): ProfileRecord["sectionContent"] {
  const base = (input ?? existing ?? createEmptySectionContent()) as ProfileRecord["sectionContent"];
  return { ...base, gamingIds: base.gamingIds ?? existing?.gamingIds ?? [] };
}

const mapProfile = (row: ProfileRow): ProfileRecord => {
  const music = { enabled: row.song_on_repeat_enabled === 1, title: row.song_on_repeat_title ?? "", artist: row.song_on_repeat_artist ?? "", url: row.song_on_repeat_url ?? "", };
  const validType = (PROFILE_STATUS_TYPES as readonly string[]).includes(row.profile_status_type) ? row.profile_status_type : null;
  const profileStatus = {
    enabled: row.profile_status_enabled === 1 && Boolean(validType),
    type: validType,
    text: row.profile_status_text ?? "",
    icon: (PROFILE_STATUS_ICONS as readonly string[]).includes(row.profile_status_icon) ? row.profile_status_icon : "briefcase",
    duration: (PROFILE_STATUS_DURATIONS as readonly string[]).includes(row.profile_status_duration) ? row.profile_status_duration : "24-hours",
    expiresAt: row.profile_status_expires_at ?? null,
    changed: false,
    music,
  };
  return {
    id: row.id,
    cardId: row.card_id,
    slug: row.slug,
    name: row.name,
    title: row.title,
    business: row.business,
    identity: readStoredIdentity(row.identity_json),
    bio: row.bio,
    phone: row.phone,
    email: row.email,
    industry: row.industry_id,
    profileImageUrl: row.profile_image_url,
    profileImageAdjustment: parseImageAdjustmentJson(row.profile_image_adjustment_json),
    profilePhotoStyle: normalizeProfilePhotoStyle(row.profile_photo_style ?? DEFAULT_PROFILE_PHOTO_STYLE),
    profilePhotoShape: row.profile_photo_shape === "square" ? "square" : "circle",
    profilePhotoSoftFade: row.profile_photo_soft_fade === 1,
    coverImageUrl: row.cover_image_url ?? null,
    coverImageAdjustment: parseImageAdjustmentJson(row.cover_image_adjustment_json),
    professionCover: isProfessionCoverMode(row.profession_cover_mode)
      ? { mode: row.profession_cover_mode, profession: isProfessionCoverId(row.profession_cover_id) ? row.profession_cover_id : "general-professional", label: row.profession_cover_label ?? null, accentColor: normalizeAccentColor(row.profession_cover_accent_color), animationEnabled: row.profession_cover_animation_enabled !== 0, }
      : null,
    sectionsConfig: parseVersionedJson(row.sections_config_json, (value) => {
      const parsed = profileSectionsConfigSchema.safeParse(value);
      return parsed.success ? (parsed.data as ProfileRecord["sectionsConfig"]) : undefined;
    }, createDefaultSectionConfig),
    sectionContent: parseVersionedJson(row.section_content_json, (value) => {
      const parsed = profileSectionContentSchema.safeParse(value);
      return parsed.success ? ({ ...parsed.data, gamingIds: parsed.data.gamingIds ?? [] } as ProfileRecord["sectionContent"]) : undefined;
    }, createEmptySectionContent),
    appearanceMode: row.appearance_mode === "dark" ? "dark" : "light",
    songOnRepeat: music,
    profileStatus,
    skills: parseJsonArray(row.skills_json),
    certifications: parseJsonArray(row.certifications_json),
    businessName: row.business_name ?? "",
    businessDescription: row.business_description ?? "",
    businessLogoUrl: row.business_logo_url ?? null,
    businessWebsite: row.business_website ?? null,
    businessServices: parseJsonArray(row.business_services_json),
    businessLinks: parseJsonArray(row.business_links_json),
    resume: row.resume_storage_key && row.resume_file_name
      ? { storageKey: row.resume_storage_key, fileName: row.resume_file_name, title: row.resume_title ?? "", isPublic: row.resume_is_public === 1 }
      : null,
    receivePayments: { enabled: false, methods: [] },
    christmas: readStoredChristmasMode(row.christmas_json),
    contactExchangeEnabled: row.contact_exchange_enabled === 1,
    ctaLabel: row.cta_label,
    ctaUrl: row.cta_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

/** Payment methods live in their own table, so they are joined on read. */
const PAYMENT_METHOD_ORDER: Record<string, number> = { gcash: 1, maya: 2, "bank-transfer": 3 };
type PaymentMethodRow = { method: string; storage_key: string; enabled: number; bank_name: string | null };

// One D1 round trip per profile read: the payment methods come back as a JSON
// column of the same row instead of two follow-up queries.
const PROFILE_WITH_PAYMENTS_SQL = "SELECT p.*, (SELECT json_group_array(json_object('method', m.method, 'storage_key', m.storage_key, 'enabled', m.enabled, 'bank_name', m.bank_name)) FROM payment_methods m WHERE m.profile_id = p.id) AS payment_methods_json FROM public_profiles p WHERE ";

function mapProfileWithPayments(row: ProfileRow | null, mediaUrlForKey: (storageKey: string) => string): ProfileRecord | null {
  if (!row) return null;
  const profile = mapProfile(row);
  const methods = parseJsonArray<PaymentMethodRow>(row.payment_methods_json)
    .sort((a, b) => (PAYMENT_METHOD_ORDER[a.method] ?? 4) - (PAYMENT_METHOD_ORDER[b.method] ?? 4));
  return { ...profile, receivePayments: { enabled: row.receive_payments_enabled === 1, methods: methods.map((item) => ({ method: item.method as NonNullable<ProfileRecord["receivePayments"]>["methods"][number]["method"], storageKey: item.storage_key, imageUrl: mediaUrlForKey(item.storage_key), enabled: item.enabled === 1, ...(item.bank_name ? { bankName: item.bank_name } : {}), })), }, };
}

async function readProfile(column: "slug" | "card_id" | "id", value: string, database?: D1Database | null): Promise<ProfileRecord | null> {
  const row = await requireDatabase(database).prepare(`${PROFILE_WITH_PAYMENTS_SQL}p.${column} = ?1`).bind(value).first<ProfileRow>();
  if (!row) return null;
  const { mediaUrlForKey } = await import("@/lib/storage/r2");
  return mapProfileWithPayments(row, mediaUrlForKey);
}

export async function getProfileBySlug(slug: string, database?: any): Promise<ProfileRecord | null> {
  return readProfile("slug", slug, database);
}

export async function getProfileByCardId(cardId: string, database?: any): Promise<ProfileRecord | null> {
  return readProfile("card_id", cardId, database);
}

export async function getProfileById(id: string, database?: any): Promise<ProfileRecord | null> {
  return readProfile("id", id, database);
}

export async function saveProfile(cardId: string, slug: string, input: ProfileFieldsInput, database?: any): Promise<ProfileRecord> {
    const db = requireDatabase(database);
    const existing = await getProfileByCardId(cardId, db);
    const id = existing?.id ?? newDatabaseId();
    const professionCover = input.professionCover === undefined ? existing?.professionCover ?? null : input.professionCover;
    const sectionsConfig = input.sectionsConfig ?? existing?.sectionsConfig ?? createDefaultSectionConfig();
    const sectionContent = mergeSectionContent(input.sectionContent, existing?.sectionContent);
    const identity = input.identity ?? existing?.identity ?? normalizeProfileIdentity(undefined);
    await db.prepare("INSERT INTO public_profiles (id, card_id, slug, name, title, business, bio, phone, email, industry_id, profile_image_url, cover_image_url, cta_label, cta_url, appearance_mode, profile_image_adjustment_json, profile_photo_style, profile_photo_shape, profile_photo_soft_fade, profession_cover_mode, profession_cover_id, profession_cover_label, profession_cover_accent_color, profession_cover_animation_enabled, cover_image_adjustment_json, business_name, business_description, business_logo_url, business_website, business_services_json, business_links_json, resume_storage_key, resume_file_name, resume_title, resume_is_public, sections_config_json, section_content_json, identity_json) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30, ?31, ?32, ?33, ?34, ?35, ?36, ?37, ?38) ON CONFLICT(card_id) DO UPDATE SET slug = excluded.slug, name = excluded.name, title = excluded.title, business = excluded.business, bio = excluded.bio, phone = excluded.phone, email = excluded.email, industry_id = excluded.industry_id, profile_image_url = excluded.profile_image_url, cover_image_url = excluded.cover_image_url, cta_label = excluded.cta_label, cta_url = excluded.cta_url, appearance_mode = excluded.appearance_mode, profile_image_adjustment_json = excluded.profile_image_adjustment_json, profile_photo_style = excluded.profile_photo_style, profile_photo_shape = excluded.profile_photo_shape, profile_photo_soft_fade = excluded.profile_photo_soft_fade, profession_cover_mode = excluded.profession_cover_mode, profession_cover_id = excluded.profession_cover_id, profession_cover_label = excluded.profession_cover_label, profession_cover_accent_color = excluded.profession_cover_accent_color, profession_cover_animation_enabled = excluded.profession_cover_animation_enabled, cover_image_adjustment_json = excluded.cover_image_adjustment_json, business_name = excluded.business_name, business_description = excluded.business_description, business_logo_url = excluded.business_logo_url, business_website = excluded.business_website, business_services_json = excluded.business_services_json, business_links_json = excluded.business_links_json, sections_config_json = excluded.sections_config_json, section_content_json = excluded.section_content_json, identity_json = excluded.identity_json, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(id, cardId, slug, input.name, input.title, input.business, input.bio, input.contact.phone, input.contact.email, input.industry, input.profileImageUrl ?? null, input.coverImageUrl ?? null, input.cta?.label ?? null, input.cta?.url ?? null, input.appearanceMode, JSON.stringify(input.profileImageAdjustment), input.profilePhotoStyle, input.profilePhotoShape, input.profilePhotoSoftFade ? 1 : 0, professionCover?.mode ?? null, professionCover?.profession ?? null, professionCover?.label ?? null, professionCover?.accentColor ?? null, professionCover?.animationEnabled ? 1 : professionCover ? 0 : null, JSON.stringify(input.coverImageAdjustment), input.businessName, input.businessDescription, input.businessLogoUrl ?? null, input.businessWebsite || null, JSON.stringify(input.businessServices), JSON.stringify(input.businessLinks), input.resume?.storageKey ?? null, input.resume?.fileName ?? null, input.resume?.title ?? null, input.resume?.isPublic ? 1 : 0, JSON.stringify(sectionsConfig), JSON.stringify(sectionContent), serializeIdentity(identity)).run();
    const profile = await getProfileByCardId(cardId, db);
    if (!profile) throw new Error("Profile was saved but could not be read back.");
    return profile;
}
export type OwnerProfileSaveResult = {
  profile: ProfileRecord;
  socialLinks: Awaited<ReturnType<typeof listSocialLinks>>;
  portfolio: PortfolioProjectRecord[];
  gallery: any[];
  removedMediaKeys: string[];
};

export class ConcurrentProfileUpdateError extends Error {
    constructor(){
        super("This profile changed in another session. Reload it before saving again.");
        this.name = "ConcurrentProfileUpdateError";
    }
}
export async function saveOwnerProfile(cardId: string, input: ProfileFieldsInput, links: SocialLinkInput[], actorId: string, database?: any, options?: any): Promise<OwnerProfileSaveResult> {
    const db = requireDatabase(database);
    const existing = await getProfileByCardId(cardId, db);
    if (!existing) throw new Error("Profile not found.");
    const portfolio = options?.portfolio;
    const currentProjects = portfolio ? await (await import("./portfolio.ts")).listPortfolioProjects(existing.id, db) : [];
    const currentGallery = options?.gallery ? await listOwnerGallery(cardId, db) : [];
    const currentProjectsById = new Map(currentProjects.map((project) => [
            project.id,
            project
        ]));
    const currentImages = new Map(currentProjects.flatMap((project) => project.images.map((image) => [
                image.id,
                { projectId: project.id, image }
            ])));
    const professionCover = input.professionCover === undefined ? existing.professionCover : input.professionCover;
    const sectionsConfig = input.sectionsConfig ?? existing.sectionsConfig;
    const sectionContent = mergeSectionContent(input.sectionContent, existing.sectionContent);
    const identity = input.identity ?? existing.identity ?? normalizeProfileIdentity(undefined);
    const idMap = new Map();
    if (portfolio) for (const project of portfolio){
        if (!project.id.startsWith("draft-project-") && !currentProjectsById.has(project.id)) throw new Error("Portfolio project does not belong to this profile.");
        idMap.set(project.id, project.id.startsWith("draft-project-") ? newDatabaseId() : project.id);
        for (const image of project.images){
            if (image.id.startsWith("draft-image-")) idMap.set(image.id, newDatabaseId());
            else {
                if (currentImages.get(image.id)?.projectId !== project.id) throw new Error("Portfolio image does not belong to this profile.");
                idMap.set(image.id, image.id);
            }
        }
    }
    const removedMediaKeys: string[] = [];
    const legacySong = input.songOnRepeat ?? existing.songOnRepeat ?? { enabled: false, title: "", artist: "", url: "" };
    const requestedStatus = input.profileStatus;
    const savedStatus = existing.profileStatus ?? { enabled: false, type: null, text: "", icon: "briefcase", duration: "24-hours", expiresAt: null, changed: false, music: legacySong };
    const nextStatus = requestedStatus ? {
        ...requestedStatus,
        music: { ...requestedStatus.music, enabled: requestedStatus.type === "song-on-repeat" && requestedStatus.enabled },
        enabled: requestedStatus.enabled && !(savedStatus.expiresAt && Date.parse(savedStatus.expiresAt) <= Date.now() && !requestedStatus.changed),
        expiresAt: requestedStatus.changed && requestedStatus.enabled ? calculateProfileStatusExpiry(requestedStatus.duration) : requestedStatus.changed ? null : savedStatus.expiresAt
    } : savedStatus;
    const song = requestedStatus ? requestedStatus.music : legacySong;
    const nextProfileImageUrl = input.profileImageUrl === undefined ? existing.profileImageUrl : input.profileImageUrl;
    const nextCoverImageUrl = input.coverImageUrl === undefined ? existing.coverImageUrl : input.coverImageUrl;
    const nextBusinessLogoUrl = input.businessLogoUrl === undefined ? existing.businessLogoUrl : input.businessLogoUrl;
    const stagedProfileKey = nextProfileImageUrl !== existing.profileImageUrl && nextProfileImageUrl ? parseOwnedProfileMediaUrl(nextProfileImageUrl, cardId, "profile") : null;
    const stagedCoverKey = nextCoverImageUrl !== existing.coverImageUrl && nextCoverImageUrl ? parseOwnedProfileMediaUrl(nextCoverImageUrl, cardId, "cover") : null;
    const stagedBusinessLogoKey = nextBusinessLogoUrl !== existing.businessLogoUrl && nextBusinessLogoUrl ? parseOwnedProfileMediaUrl(nextBusinessLogoUrl, cardId, "business-logo") : null;
    const stagedResumeKey = input.resume?.storageKey && input.resume.storageKey !== existing.resume?.storageKey ? input.resume.storageKey : null;
    if (existing.profileImageUrl !== nextProfileImageUrl) {
        const key = existing.profileImageUrl ? parseOwnedProfileMediaUrl(existing.profileImageUrl, cardId, "profile") : null;
        if (key) removedMediaKeys.push(key);
    }
    if (existing.coverImageUrl !== nextCoverImageUrl) {
        const key = existing.coverImageUrl ? parseOwnedProfileMediaUrl(existing.coverImageUrl, cardId, "cover") : null;
        if (key) removedMediaKeys.push(key);
    }
    if (existing.businessLogoUrl !== nextBusinessLogoUrl) {
        const key = existing.businessLogoUrl ? parseOwnedProfileMediaUrl(existing.businessLogoUrl, cardId, "business-logo") : null;
        if (key) removedMediaKeys.push(key);
    }
    if (existing.resume?.storageKey && existing.resume.storageKey !== (input.resume?.storageKey ?? null)) removedMediaKeys.push(existing.resume.storageKey);
    const statements = [
        db.prepare("UPDATE public_profiles SET name = ?1, title = ?2, business = ?3, bio = ?4, phone = ?5, email = ?6, industry_id = ?7, profile_image_url = ?8, cover_image_url = ?9, cta_label = ?10, cta_url = ?11, appearance_mode = ?12, profile_image_adjustment_json = ?13, profile_photo_style = ?14, profile_photo_shape = ?15, profile_photo_soft_fade = ?16, profession_cover_mode = ?17, profession_cover_id = ?18, profession_cover_label = ?19, profession_cover_accent_color = ?20, profession_cover_animation_enabled = ?21, cover_image_adjustment_json = ?22, skills_json = ?23, certifications_json = ?24, business_name = ?25, business_description = ?26, business_logo_url = ?27, business_website = ?28, business_services_json = ?29, business_links_json = ?30, resume_storage_key = ?31, resume_file_name = ?32, resume_title = ?33, resume_is_public = ?34, sections_config_json = ?35, section_content_json = ?36, identity_json = ?54, song_on_repeat_enabled = ?37, song_on_repeat_title = ?38, song_on_repeat_artist = ?39, song_on_repeat_url = ?40, profile_status_enabled = ?41, profile_status_type = ?42, profile_status_text = ?43, profile_status_icon = ?44, profile_status_duration = ?45, profile_status_expires_at = ?46, profile_status_changed_at = CASE WHEN ?47 = 1 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE profile_status_changed_at END, updated_at = CASE WHEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') = updated_at THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0.001 seconds') ELSE strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END WHERE card_id = ?48 AND (?49 IS NULL OR updated_at = ?49) AND (?50 IS NULL OR (EXISTS (SELECT 1 FROM staged_media WHERE card_id = ?48 AND storage_key = ?50 AND media_kind = 'profile' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE card_id = ?48 AND storage_key = ?50))) AND (?51 IS NULL OR (EXISTS (SELECT 1 FROM staged_media WHERE card_id = ?48 AND storage_key = ?51 AND media_kind = 'cover' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE card_id = ?48 AND storage_key = ?51))) AND (?52 IS NULL OR (EXISTS (SELECT 1 FROM staged_media WHERE card_id = ?48 AND storage_key = ?52 AND media_kind = 'business-logo' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE card_id = ?48 AND storage_key = ?52))) AND (?53 IS NULL OR (EXISTS (SELECT 1 FROM staged_media WHERE card_id = ?48 AND storage_key = ?53 AND media_kind = 'resume' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE card_id = ?48 AND storage_key = ?53)))").bind(input.name, input.title, input.business, input.bio, input.contact.phone, input.contact.email, input.industry, nextProfileImageUrl, nextCoverImageUrl, input.cta?.label ?? null, input.cta?.url ?? null, input.appearanceMode, JSON.stringify(input.profileImageAdjustment), input.profilePhotoStyle, input.profilePhotoShape, input.profilePhotoSoftFade ? 1 : 0, professionCover?.mode ?? null, professionCover?.profession ?? null, professionCover?.label ?? null, professionCover?.accentColor ?? null, professionCover ? professionCover.animationEnabled ? 1 : 0 : null, JSON.stringify(input.coverImageAdjustment), JSON.stringify(input.skills), JSON.stringify(input.certifications), input.businessName, input.businessDescription, nextBusinessLogoUrl, input.businessWebsite || null, JSON.stringify(input.businessServices), JSON.stringify(input.businessLinks), input.resume?.storageKey ?? null, input.resume?.fileName ?? null, input.resume?.title ?? null, input.resume?.isPublic ? 1 : 0, JSON.stringify(sectionsConfig), JSON.stringify(sectionContent), song.enabled ? 1 : 0, song.title, song.artist, song.url, nextStatus.enabled ? 1 : 0, nextStatus.type, nextStatus.text, nextStatus.icon, nextStatus.duration, nextStatus.expiresAt, requestedStatus?.changed ? 1 : 0, cardId, options?.expectedUpdatedAt ?? null, stagedProfileKey, stagedCoverKey, stagedBusinessLogoKey, stagedResumeKey, serializeIdentity(identity)),
        db.prepare("INSERT INTO portfolio_projects (id, profile_id, title, category, description, featured, sort_order) SELECT 'optimistic-conflict', NULL, '', '', '', 0, 0 WHERE changes() = 0"),
        ...[
            stagedProfileKey,
            stagedCoverKey,
            stagedBusinessLogoKey,
            stagedResumeKey
        ].filter((key) => Boolean(key)).map((key) => db.prepare("DELETE FROM staged_media WHERE card_id = ?1 AND storage_key = ?2").bind(cardId, key)),
        db.prepare("DELETE FROM social_links WHERE profile_id = ?1").bind(existing.id),
        ...socialStatements(existing.id, links, db)
    ];
    // Christmas mode is saved only when the editor sends it, so an older editor
    // (or any save without it) keeps what is stored.
    if (input.christmas) {
        // The optional Christmas photo follows the profile photo rules: a new
        // photo must be this card's own staged upload, the old one is queued for
        // cleanup, and a URL that is not this card's own is ignored.
        const currentChristmasPhoto = existing.christmas?.photoUrl ?? null;
        let christmasToSave = input.christmas;
        let stagedChristmasKey: string | null = null;
        if ((christmasToSave.photoUrl ?? null) !== currentChristmasPhoto) {
            const nextPhoto = christmasToSave.photoUrl ?? null;
            const nextKey = nextPhoto ? parseOwnedProfileMediaUrl(nextPhoto, cardId, "christmas") : null;
            if (nextPhoto && !nextKey) christmasToSave = { ...christmasToSave, photoUrl: currentChristmasPhoto };
            else {
                stagedChristmasKey = nextKey;
                const oldKey = currentChristmasPhoto ? parseOwnedProfileMediaUrl(currentChristmasPhoto, cardId, "christmas") : null;
                if (oldKey) removedMediaKeys.push(oldKey);
            }
        }
        statements.push(db.prepare("UPDATE public_profiles SET christmas_json = ?1 WHERE card_id = ?2 AND (?3 IS NULL OR (EXISTS (SELECT 1 FROM staged_media WHERE card_id = ?2 AND storage_key = ?3 AND media_kind = 'profile' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE card_id = ?2 AND storage_key = ?3)))").bind(serializeChristmasMode(christmasToSave), cardId, stagedChristmasKey));
        if (stagedChristmasKey) {
            // Abort the whole save when the staged photo has expired or is being cleaned up.
            statements.push(db.prepare("INSERT INTO portfolio_projects (id, profile_id, title, category, description, featured, sort_order) SELECT 'christmas-photo-missing', NULL, '', '', '', 0, 0 WHERE changes() = 0"));
            statements.push(db.prepare("DELETE FROM staged_media WHERE card_id = ?1 AND storage_key = ?2").bind(cardId, stagedChristmasKey));
        }
    }
    const incomingPayments = input.receivePayments;
    if (incomingPayments) {
        const oldMethods = await db.prepare("SELECT storage_key FROM payment_methods WHERE profile_id = ?1").bind(existing.id).all<{ storage_key: string }>();
        const newKeys = new Set(incomingPayments.methods.map((method) => method.storageKey));
        for (const row of oldMethods.results ?? [])if (!newKeys.has(row.storage_key)) removedMediaKeys.push(row.storage_key);
        statements.push(db.prepare("UPDATE public_profiles SET receive_payments_enabled = ?1 WHERE card_id = ?2").bind(incomingPayments.enabled ? 1 : 0, cardId));
        for (const method of incomingPayments.methods){
            const current = existing.receivePayments?.methods.find((item) => item.method === method.method);
            if (current?.storageKey === method.storageKey) statements.push(db.prepare("UPDATE payment_methods SET enabled = ?1, bank_name = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE profile_id = ?3 AND method = ?4 AND storage_key = ?5").bind(method.enabled ? 1 : 0, method.bankName ?? null, existing.id, method.method, method.storageKey));
            else {
                if (current) statements.push(db.prepare("DELETE FROM payment_methods WHERE profile_id = ?1 AND method = ?2 AND storage_key = ?3").bind(existing.id, method.method, current.storageKey));
                statements.push(db.prepare("INSERT INTO payment_methods (profile_id, method, storage_key, enabled, bank_name) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM staged_payment_media WHERE storage_key = ?3 AND card_id = ?6) AND EXISTS (SELECT 1 FROM staged_media WHERE storage_key = ?3 AND card_id = ?6 AND media_kind = 'payment-qr' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE storage_key = ?3 AND card_id = ?6)").bind(existing.id, method.method, method.storageKey, method.enabled ? 1 : 0, method.bankName ?? null, cardId));
                statements.push(db.prepare("INSERT INTO payment_methods (profile_id, method, storage_key, enabled, bank_name) SELECT 'invalid-payment-config', '', '', 0, NULL WHERE changes() = 0"));
                statements.push(db.prepare("DELETE FROM staged_payment_media WHERE storage_key = ?1 AND card_id = ?2").bind(method.storageKey, cardId));
                statements.push(db.prepare("DELETE FROM staged_media WHERE storage_key = ?1 AND card_id = ?2").bind(method.storageKey, cardId));
            }
        }
        for (const row of oldMethods.results ?? [])if (!newKeys.has(row.storage_key)) statements.push(db.prepare("DELETE FROM payment_methods WHERE profile_id = ?1 AND storage_key = ?2").bind(existing.id, row.storage_key));
    }
    const append = (statement: any) => {
        statements.push(statement);
    };
    if (portfolio && options?.expectedUpdatedAt) {}
    if (portfolio) {
        const keptProjects = new Set(portfolio.filter((project: any) => !project.id.startsWith("draft-project-")).map((project: any) => project.id));
        const keptImages = new Set(portfolio.flatMap((project: any) => project.images.filter((image: any) => !image.id.startsWith("draft-image-")).map((image: any) => image.id)));
        for (const project of currentProjects){
            if (!keptProjects.has(project.id)) {
                removedMediaKeys.push(...project.images.map((image) => image.storageKey));
                append(db.prepare("DELETE FROM portfolio_projects WHERE id = ?1 AND profile_id = ?2").bind(project.id, existing.id));
            } else for (const image of project.images)if (!keptImages.has(image.id)) {
                removedMediaKeys.push(image.storageKey);
                append(db.prepare("DELETE FROM portfolio_project_images WHERE id = ?1 AND project_id = ?2").bind(image.id, project.id));
            }
        }
        for (const project of portfolio){
            const projectId = idMap.get(project.id);
            append(project.id.startsWith("draft-project-") ? db.prepare("INSERT INTO portfolio_projects (id, profile_id, title, category, description, project_date, external_url, featured, sort_order) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)").bind(projectId, existing.id, project.title, project.category, project.description, project.projectDate, project.externalUrl, project.featured ? 1 : 0, project.sortOrder) : db.prepare("UPDATE portfolio_projects SET title = ?1, category = ?2, description = ?3, project_date = ?4, external_url = ?5, featured = ?6, sort_order = ?7, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?8 AND profile_id = ?9").bind(project.title, project.category, project.description, project.projectDate, project.externalUrl, project.featured ? 1 : 0, project.sortOrder, projectId, existing.id));
            if (!project.id.startsWith("draft-project-")) append(db.prepare("INSERT INTO portfolio_projects (id, profile_id, title, category, description, featured, sort_order) SELECT 'optimistic-conflict', NULL, '', '', '', 0, 0 WHERE changes() = 0"));
            for (const image of project.images){
                const imageId = idMap.get(image.id);
                const oldImage = currentImages.get(image.id)?.image;
                if (oldImage && oldImage.storageKey !== image.storageKey) removedMediaKeys.push(oldImage.storageKey);
                const values = [
                    image.storageKey,
                    image.imageUrl ?? null,
                    image.altText,
                    image.sortOrder,
                    JSON.stringify(image.adjustment),
                    imageId,
                    projectId
                ];
                if (image.id.startsWith("draft-image-")) {
                    append(db.prepare("INSERT INTO portfolio_project_images (storage_key, image_url, alt_text, sort_order, adjustment_json, id, project_id) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE EXISTS (SELECT 1 FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?8) AND EXISTS (SELECT 1 FROM staged_media WHERE storage_key = ?1 AND card_id = ?8 AND media_kind = 'portfolio' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE storage_key = ?1 AND card_id = ?8)").bind(...values, cardId));
                    append(db.prepare("INSERT INTO portfolio_projects (id, profile_id, title, category, description, featured, sort_order) SELECT 'optimistic-conflict', NULL, '', '', '', 0, 0 WHERE changes() = 0"));
                } else {
                    const imageChangedStorageKey = currentImages.get(image.id)?.image.storageKey !== image.storageKey;
                    append(imageChangedStorageKey ? db.prepare("UPDATE portfolio_project_images SET storage_key = ?1, image_url = ?2, alt_text = ?3, sort_order = ?4, adjustment_json = ?5, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?6 AND project_id = ?7 AND EXISTS (SELECT 1 FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?8) AND EXISTS (SELECT 1 FROM staged_media WHERE storage_key = ?1 AND card_id = ?8 AND media_kind = 'portfolio' AND cleanup_token IS NULL) AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue WHERE storage_key = ?1 AND card_id = ?8)").bind(...values, cardId) : db.prepare("UPDATE portfolio_project_images SET storage_key = ?1, image_url = ?2, alt_text = ?3, sort_order = ?4, adjustment_json = ?5, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?6 AND project_id = ?7").bind(...values));
                    append(db.prepare("INSERT INTO portfolio_projects (id, profile_id, title, category, description, featured, sort_order) SELECT 'optimistic-conflict', NULL, '', '', '', 0, 0 WHERE changes() = 0"));
                }
                append(db.prepare("DELETE FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?2").bind(image.storageKey, cardId));
                append(db.prepare("DELETE FROM staged_media WHERE storage_key = ?1 AND card_id = ?2").bind(image.storageKey, cardId));
            }
        }
    }
    for (const storageKey of new Set(removedMediaKeys)){
        if (parseMediaKey(storageKey)?.cardId !== cardId) continue;
        append(db.prepare("INSERT OR IGNORE INTO media_cleanup_queue (storage_key, card_id) SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM public_profiles p WHERE p.card_id = ?2 AND (p.profile_image_url = ?3 OR p.cover_image_url = ?3 OR p.business_logo_url = ?3 OR p.resume_storage_key = ?1 OR EXISTS (SELECT 1 FROM payment_methods pm WHERE pm.profile_id = p.id AND pm.storage_key = ?1) OR EXISTS (SELECT 1 FROM portfolio_images pi WHERE pi.profile_id = p.id AND pi.storage_key = ?1) OR EXISTS (SELECT 1 FROM portfolio_project_images ppi JOIN portfolio_projects pp ON pp.id = ppi.project_id WHERE pp.profile_id = p.id AND ppi.storage_key = ?1) OR json_extract(CASE WHEN json_valid(p.christmas_json) THEN p.christmas_json ELSE '{}' END, '$.photoUrl') = ?3 OR EXISTS (SELECT 1 FROM json_tree(CASE WHEN json_valid(p.section_content_json) THEN p.section_content_json ELSE '{}' END) AS content WHERE content.type = 'text' AND content.value IN (?1, ?3))))").bind(storageKey, cardId, mediaUrlForKey(storageKey)));
    }
    if (options?.gallery) {
        const galleryStatements = await galleryWriteStatements(cardId, options.gallery, currentGallery, db);
        statements.push(...galleryStatements.statements);
        removedMediaKeys.push(...galleryStatements.removedMediaKeys);
    }
    append(db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, 'owner', ?2, 'profile_updated', 'public_profile', ?3, ?4)").bind(newDatabaseId(), actorId, existing.id, JSON.stringify({ socialLinkCount: links.length, portfolioProjectCount: portfolio?.length })));
    let results;
    try {
        results = await db.batch(statements);
    } catch (error) {
        if (options?.expectedUpdatedAt && (await getProfileByCardId(cardId, db))?.updatedAt !== options.expectedUpdatedAt) throw new ConcurrentProfileUpdateError();
        throw error;
    }
    if (results[0]?.meta.changes !== 1) throw new ConcurrentProfileUpdateError();
    const profile = await getProfileByCardId(cardId, db);
    if (!profile) throw new Error("Profile was saved but could not be read back.");
    const savedPortfolio = portfolio ? await (await import("./portfolio.ts")).listPortfolioProjects(profile.id, db) : [];
    const gallery = options?.gallery ? await listOwnerGallery(cardId, db) : [];
    return { profile, socialLinks: await listSocialLinks(profile.id, db), portfolio: savedPortfolio, gallery, removedMediaKeys };
}
export async function updateProfileAppearance(cardId: string, appearanceMode: string, actorId: string, database?: any): Promise<void> {
    const db = requireDatabase(database);
    const result = await db.batch([
        db.prepare("UPDATE public_profiles SET appearance_mode = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?2").bind(appearanceMode, cardId),
        db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, 'owner', ?2, 'profile_appearance_updated', 'public_profile', (SELECT id FROM public_profiles WHERE card_id = ?3), ?4)").bind(newDatabaseId(), actorId, cardId, JSON.stringify({ appearanceMode }))
    ]);
    if (result[0]?.meta.changes !== 1) throw new Error("Profile not found.");
}
export async function updateProfileImage(cardId: string, imageUrl: string | null, actorId: string, adjustment: any = DEFAULT_IMAGE_ADJUSTMENT, database?: any): Promise<ProfileRecord> {
    const db = requireDatabase(database);
    const result = await db.batch([
        db.prepare("UPDATE public_profiles SET profile_image_url = ?1, profile_image_adjustment_json = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?3").bind(imageUrl, JSON.stringify(adjustment), cardId),
        db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, 'owner', ?2, 'profile_image_updated', 'public_profile', (SELECT id FROM public_profiles WHERE card_id = ?3), ?4)").bind(newDatabaseId(), actorId, cardId, JSON.stringify({ hasImage: Boolean(imageUrl) }))
    ]);
    if (result[0]?.meta.changes !== 1) throw new Error("Profile not found.");
    const profile = await getProfileByCardId(cardId, db);
    if (!profile) throw new Error("Profile image was saved but could not be read back.");
    return profile;
}
export async function updateProfileCoverImage(cardId: string, imageUrl: string | null, actorId: string, adjustment: any = DEFAULT_IMAGE_ADJUSTMENT, database?: any): Promise<ProfileRecord> {
    const db = requireDatabase(database);
    const result = await db.batch([
        db.prepare("UPDATE public_profiles SET cover_image_url = ?1, cover_image_adjustment_json = ?2, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?3").bind(imageUrl, JSON.stringify(adjustment), cardId),
        db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, 'owner', ?2, 'profile_cover_image_updated', 'public_profile', (SELECT id FROM public_profiles WHERE card_id = ?3), ?4)").bind(newDatabaseId(), actorId, cardId, JSON.stringify({ hasImage: Boolean(imageUrl) }))
    ]);
    if (result[0]?.meta.changes !== 1) throw new Error("Profile not found.");
    const profile = await getProfileByCardId(cardId, db);
    if (!profile) throw new Error("Profile cover image was saved but could not be read back.");
    return profile;
}
