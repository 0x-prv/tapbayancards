import { z } from "zod";
import { INDUSTRY_IDS } from "../themes.ts";
import { DEFAULT_IMAGE_ADJUSTMENT } from "@/types/image-adjustment";
import { imageAdjustmentSchema } from "@/lib/validation/image-adjustment";
import { PROFILE_PHOTO_STYLES, DEFAULT_PROFILE_PHOTO_STYLE } from "@/types/profile";
import { PROFESSION_COVER_IDS, PROFESSION_COVER_MODES } from "@/types/profession-cover";
import { profileSectionContentSchema, profileSectionsConfigSchema } from "@/lib/validation/profile-sections";
import { normalizeProfileIdentity, PROFILE_IDENTITY_LIMITS, PROFILE_TYPES } from "@/types/profile-identity";
import { christmasModeSchema } from "./christmas.ts";
import { PAYMENT_METHODS, PROFILE_STATUS_DURATIONS, PROFILE_STATUS_ICONS, PROFILE_STATUS_TYPES } from "@/types/profile";
export const receivePaymentsSchema = z.object({
    enabled: z.boolean(),
    methods: z.array(z.object({ method: z.enum(PAYMENT_METHODS), storageKey: z.string().trim().min(1).max(512), imageUrl: z.string().trim().max(2048), enabled: z.boolean(), bankName: z.string().trim().max(100).optional() }).strict().refine((method) => Boolean(method.storageKey && method.imageUrl), "Add a QR image before configuring a payment method.")).max(4)
}).strict().superRefine((value, context) => {
    const methods = value.methods.map((method) => method.method);
    if (new Set(methods).size !== methods.length) context.addIssue({ code: "custom", path: ["methods"], message: "Each payment method can only have one QR code." });
}).optional();
const SONG_LINK_HOSTS = new Set([
    "open.spotify.com",
    "music.apple.com",
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be"
]);
export function isSupportedSongUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && SONG_LINK_HOSTS.has(url.hostname.toLowerCase()) && !url.username && !url.password && !url.port;
    } catch  {
        return false;
    }
}
export const songOnRepeatSchema = z.object({ enabled: z.boolean(), title: z.string().trim().max(100), artist: z.string().trim().max(80).default(""), url: z.string().trim().max(2048).default("") }).strict().superRefine((value, context) => {
    if (value.enabled && !value.title) context.addIssue({ code: "custom", path: ["title"], message: "Add a song title before turning Song on Repeat on." });
    if (value.url && !isSupportedSongUrl(value.url)) context.addIssue({ code: "custom", path: ["url"], message: "Use an HTTPS link from Spotify, Apple Music, YouTube, or YouTube Music." });
});
export const profileStatusSchema = z.object({ enabled: z.boolean(), type: z.enum(PROFILE_STATUS_TYPES).nullable(), text: z.string().trim().max(60), icon: z.enum(PROFILE_STATUS_ICONS), duration: z.enum(PROFILE_STATUS_DURATIONS), changed: z.boolean().optional().default(false), music: songOnRepeatSchema }).strict().superRefine((value, context) => {
    if (value.enabled && !value.type) context.addIssue({ code: "custom", path: ["type"], message: "Choose a profile status." });
    if (value.enabled && value.type !== "song-on-repeat" && !value.text) context.addIssue({ code: "custom", path: ["text"], message: "Add a status message." });
    if (value.enabled && value.type === "song-on-repeat" && !value.music.title.trim()) context.addIssue({ code: "custom", path: ["music", "title"], message: "Add a song title." });
});
export function calculateProfileStatusExpiry(duration: string, now: Date = new Date()): string | null {
    const durations: Record<string, number> = { "1-hour": 60 * 60 * 1000, "8-hours": 8 * 60 * 60 * 1000, "24-hours": 24 * 60 * 60 * 1000, "7-days": 7 * 24 * 60 * 60 * 1000 };
    return duration === "until-removed" ? null : new Date(now.getTime() + durations[duration]).toISOString();
}
export const industryIdSchema = z.enum(INDUSTRY_IDS);
export const appearanceModeSchema = z.enum([
    "light",
    "dark"
]).default("light");
export const professionCoverSchema = z.object({ mode: z.enum(PROFESSION_COVER_MODES), profession: z.enum(PROFESSION_COVER_IDS), label: z.string().trim().max(80).nullable(), accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(), animationEnabled: z.boolean() }).strict();
export const contactInformationSchema = z.object({ phone: z.string().trim().max(40), email: z.string().trim().email().max(254) });
export const ctaConfigurationSchema = z.object({
    label: z.string().trim().min(1).max(80),
    url: z.string().trim().url().max(2048).refine((value) => {
        try {
            const url = new URL(value);
            return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname) && !url.username && !url.password;
        } catch  {
            return false;
        }
    }, "Use a public http:// or https:// booking URL.")
});
const profileMediaUrlSchema = z.string().trim().max(2048).refine((value) => {
    if (value.startsWith("/api/media/")) return !value.includes("..") && !/[\u0000\s]/.test(value);
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch  {
        return false;
    }
}, "Enter a valid image URL.");
function isPublicHttpUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname) && !url.username && !url.password;
    } catch  {
        return false;
    }
}
/** Professional, student or gamer identity. Every text field is optional; every set is stored so switching types loses nothing. */
export const profileIdentitySchema = z.object({
    profileType: z.enum(PROFILE_TYPES).default("professional"),
    profileTypes: z.array(z.enum(PROFILE_TYPES)).max(PROFILE_TYPES.length).default([]),
    studentStatus: z.string().trim().max(PROFILE_IDENTITY_LIMITS.studentStatus).default(""),
    school: z.string().trim().max(PROFILE_IDENTITY_LIMITS.school).default(""),
    course: z.string().trim().max(PROFILE_IDENTITY_LIMITS.course).default(""),
    ign: z.string().trim().max(PROFILE_IDENTITY_LIMITS.ign).default(""),
    mainGame: z.string().trim().max(PROFILE_IDENTITY_LIMITS.mainGame).default(""),
    team: z.string().trim().max(PROFILE_IDENTITY_LIMITS.team).default("")
}).strict().transform((identity) => normalizeProfileIdentity(identity));
export const profileFieldsSchema = z.object({
    // Identity fields are optional: an owner can save with any of them blank.
    name: z.string().trim().max(120).default(""),
    title: z.string().trim().max(160).default(""),
    business: z.string().trim().max(160).default(""),
    identity: profileIdentitySchema.optional(),
    bio: z.string().trim().max(2000),
    industry: industryIdSchema,
    profileImageUrl: profileMediaUrlSchema.nullable().optional(),
    profileImageAdjustment: imageAdjustmentSchema.default({ ...DEFAULT_IMAGE_ADJUSTMENT }),
    profilePhotoStyle: z.enum(PROFILE_PHOTO_STYLES).default(DEFAULT_PROFILE_PHOTO_STYLE),
    profilePhotoShape: z.enum([
        "circle",
        "square"
    ]).default("circle"),
    profilePhotoSoftFade: z.boolean().default(false),
    coverImageUrl: profileMediaUrlSchema.nullable().optional(),
    coverImageAdjustment: imageAdjustmentSchema.default({ ...DEFAULT_IMAGE_ADJUSTMENT }),
    professionCover: professionCoverSchema.nullable().optional(),
    sectionsConfig: profileSectionsConfigSchema.optional(),
    sectionContent: profileSectionContentSchema.optional(),
    appearanceMode: appearanceModeSchema,
    contact: contactInformationSchema,
    cta: ctaConfigurationSchema.nullable().optional(),
    skills: z.array(z.object({ name: z.string().trim().min(1).max(80), specialization: z.string().trim().max(120), proficiency: z.enum(["beginner", "intermediate", "advanced", "expert"]).optional() }).strict()).max(30).default([]),
    certifications: z.array(z.object({ title: z.string().trim().min(1).max(120), issuer: z.string().trim().min(1).max(120), year: z.number().int().min(1900).max(new Date().getFullYear() + 10).optional() }).strict()).max(30).default([]),
    businessName: z.string().trim().max(160).default(""),
    businessDescription: z.string().trim().max(2000).default(""),
    businessLogoUrl: profileMediaUrlSchema.nullable().optional(),
    businessWebsite: z.string().trim().max(2048).refine((value) => !value || isPublicHttpUrl(value), "Use a public http:// or https:// business website.").default(""),
    businessServices: z.array(z.object({ title: z.string().trim().min(1).max(120), description: z.string().trim().max(1000).default(""), price: z.string().trim().max(40).optional() }).strict()).max(30).default([]),
    businessLinks: z.array(z.object({
        label: z.string().trim().min(1).max(80),
        url: z.string().trim().min(1).max(2048).refine(isPublicHttpUrl, "Use a public http:// or https:// link.")
    }).strict()).max(20).default([]),
    resume: z.object({ storageKey: z.string().regex(/^profiles\/[A-Za-z0-9_-]+\/resume\/[a-f0-9]{64}\.pdf$/i), fileName: z.string().trim().min(1).max(180), title: z.string().trim().max(120).default(""), isPublic: z.boolean().default(false) }).strict().nullable().default(null),
    receivePayments: receivePaymentsSchema,
    christmas: christmasModeSchema.optional(),
    songOnRepeat: songOnRepeatSchema.optional(),
    profileStatus: profileStatusSchema.optional()
});
export const publicSlugSchema = z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export type ProfileIdentityInput = z.infer<typeof profileIdentitySchema>;
export type ProfileFieldsInput = z.infer<typeof profileFieldsSchema>;
export type ReceivePaymentsInput = z.infer<typeof receivePaymentsSchema>;
export type ProfileStatusInput = z.infer<typeof profileStatusSchema>;
export type SongOnRepeatInput = z.infer<typeof songOnRepeatSchema>;
export type ProfessionCoverInput = z.infer<typeof professionCoverSchema>;
