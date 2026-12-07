import { z } from "zod";
import { profileFieldsSchema } from "./profile.ts";
import { socialLinksInputSchema } from "./social.ts";
import { portfolioProjectSchema } from "./upload.ts";
import { imageAdjustmentSchema } from "./image-adjustment.ts";
import { NEW_PORTFOLIO_PROFILE_PHOTO_STYLE, PROFILE_PHOTO_STYLES } from "@/types/profile";
import { DEFAULT_NEW_PROFESSION_COVER } from "@/types/profession-cover";
import { professionCoverSchema } from "./profile.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "@/types/profile-sections";
import { GALLERY_MAX_ALBUMS, GALLERY_MAX_PHOTOS } from "@/types/gallery";
const ownerGalleryPhotoSchema = z.object({ id: z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/), storageKey: z.string().trim().min(1).max(512), imageUrl: z.string().trim().max(2048), caption: z.string().trim().max(240), sortOrder: z.number().int().min(0).max(GALLERY_MAX_PHOTOS - 1), width: z.number().int().min(1).max(1600), height: z.number().int().min(1).max(1600) });
export const ownerGallerySnapshotSchema = z.array(z.object({ id: z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/), title: z.string().trim().min(1).max(80), description: z.string().trim().max(1000), sortOrder: z.number().int().min(0).max(GALLERY_MAX_ALBUMS - 1), coverPhotoId: z.string().trim().min(1).max(80).nullable(), photos: z.array(ownerGalleryPhotoSchema).max(GALLERY_MAX_PHOTOS) })).max(GALLERY_MAX_ALBUMS).superRefine((albums, context) => {
    const albumIds = new Set();
    const albumOrders = new Set();
    const photoIds = new Set();
    const storageKeys = new Set();
    let totalPhotos = 0;
    albums.forEach((album, albumIndex) => {
        if (albumIds.has(album.id)) context.addIssue({ code: "custom", path: [albumIndex, "id"], message: "Gallery albums must have unique IDs." });
        if (albumOrders.has(album.sortOrder)) context.addIssue({ code: "custom", path: [albumIndex, "sortOrder"], message: "Gallery album order values must be unique." });
        albumIds.add(album.id);
        albumOrders.add(album.sortOrder);
        if (album.photos.length > GALLERY_MAX_PHOTOS) context.addIssue({ code: "custom", path: [albumIndex, "photos"], message: "Gallery album photo limit exceeded." });
        if (album.coverPhotoId && !album.photos.some((photo) => photo.id === album.coverPhotoId)) context.addIssue({ code: "custom", path: [albumIndex, "coverPhotoId"], message: "Choose a cover photo from this album." });
        const photoOrders = new Set();
        album.photos.forEach((photo, photoIndex) => {
            totalPhotos += 1;
            if (photoIds.has(photo.id)) context.addIssue({ code: "custom", path: [albumIndex, "photos", photoIndex, "id"], message: "Gallery photo IDs must be unique." });
            if (storageKeys.has(photo.storageKey)) context.addIssue({ code: "custom", path: [albumIndex, "photos", photoIndex, "storageKey"], message: "A Gallery photo cannot be used more than once." });
            if (photoOrders.has(photo.sortOrder)) context.addIssue({ code: "custom", path: [albumIndex, "photos", photoIndex, "sortOrder"], message: "Photo order values must be unique within an album." });
            photoIds.add(photo.id);
            storageKeys.add(photo.storageKey);
            photoOrders.add(photo.sortOrder);
        });
    });
    if (totalPhotos > GALLERY_MAX_PHOTOS) context.addIssue({ code: "custom", path: [], message: "A Gallery can contain up to 100 photos." });
});
const ownerPortfolioImageSchema = z.object({ id: z.string().trim().min(1).max(160), storageKey: z.string().trim().min(1).max(512), imageUrl: z.string().trim().max(2048).nullable().optional(), altText: z.string().trim().min(1).max(240), sortOrder: z.number().int().min(0).max(7), adjustment: imageAdjustmentSchema.default({ x: 50, y: 50, zoom: 1 }) });
export const ownerPortfolioSnapshotSchema = z.array(z.object({ id: z.string().trim().min(1).max(160), ...portfolioProjectSchema.shape, images: z.array(ownerPortfolioImageSchema).max(8) })).max(30).superRefine((projects, context) => {
    const projectIds = new Set();
    const imageIds = new Set();
    projects.forEach((project, projectIndex) => {
        if (projectIds.has(project.id)) context.addIssue({ code: "custom", path: [projectIndex, "id"], message: "Duplicate project." });
        projectIds.add(project.id);
        project.images.forEach((image, imageIndex) => {
            if (imageIds.has(image.id)) context.addIssue({ code: "custom", path: [projectIndex, "images", imageIndex, "id"], message: "Duplicate image." });
            imageIds.add(image.id);
        });
    });
});
export const ownerClaimSchema = z.object({
    cardId: z.string().trim().min(1).max(100),
    secret: z.string().trim().min(40).max(100),
    confirmPossession: z.literal(true),
    profile: profileFieldsSchema.extend({
        profilePhotoStyle: z.enum(PROFILE_PHOTO_STYLES).default(NEW_PORTFOLIO_PROFILE_PHOTO_STYLE),
        professionCover: professionCoverSchema.default(DEFAULT_NEW_PROFESSION_COVER),
        sectionsConfig: profileFieldsSchema.shape.sectionsConfig.default(() => createDefaultSectionConfig()),
        sectionContent: profileFieldsSchema.shape.sectionContent.default(() => createEmptySectionContent())
    }),
    socialLinks: socialLinksInputSchema
});
export const ownerProfileUpdateSchema = z.object({ cardId: z.string().trim().min(1).max(100), profile: profileFieldsSchema, socialLinks: socialLinksInputSchema, portfolio: ownerPortfolioSnapshotSchema.optional(), gallery: ownerGallerySnapshotSchema.optional(), expectedUpdatedAt: z.string().trim().min(1).max(64).optional() }).superRefine((value, context) => {
    if ((value.portfolio || value.gallery) && !value.expectedUpdatedAt) context.addIssue({ code: "custom", path: ["expectedUpdatedAt"], message: "A profile version is required for content saves." });
    const config = value.profile.sectionsConfig;
    const content = value.profile.sectionContent;
    if (config && content) {
        const configuredCustom = config.sections.filter((section) => section.type === "custom").map((section) => section.id).sort();
        const contentCustom = content.customSections.map((section) => section.id).sort();
        if (configuredCustom.length !== contentCustom.length || configuredCustom.some((id, index) => id !== contentCustom[index])) context.addIssue({ code: "custom", path: ["profile", "sectionContent", "customSections"], message: "Custom section settings and content must match." });
    }
});
/** Safe diagnostics for logs: validation codes and field paths only, never rejected values. */ export function getOwnerProfileValidationDiagnostics(error: z.ZodError): Array<{ code: string; path: string }> {
    return error.issues.flatMap((issue) => {
        const basePath = issue.path.map(String);
        if (issue.code === "unrecognized_keys") {
            const keys = ((issue as unknown as { keys: string[] }).keys ?? []).filter((key: string) => /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key)).slice(0, 8);
            if (keys.length) return keys.map((key) => ({ code: issue.code, path: [...basePath, key].join(".") }));
        }
        return [
            { code: issue.code, path: basePath.join(".") || "<root>" }
        ];
    }).slice(0, 20);
}
export const ownerProfileAppearanceSchema = z.object({ appearanceMode: z.enum(["light", "dark"]) });
export const ownerRecoverySchema = z.object({ token: z.string().trim().min(40).max(200) });

export type OwnerClaimInput = z.infer<typeof ownerClaimSchema>;
export type OwnerProfileUpdateInput = z.infer<typeof ownerProfileUpdateSchema>;
export type OwnerPortfolioSnapshotInput = z.infer<typeof ownerPortfolioSnapshotSchema>;
export type OwnerGallerySnapshotInput = z.infer<typeof ownerGallerySnapshotSchema>;
