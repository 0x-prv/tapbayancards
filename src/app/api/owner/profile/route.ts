import { NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { ConcurrentProfileUpdateError, getProfileByCardId, saveOwnerProfile, updateProfileAppearance } from "@/lib/db/profiles";
import { getOwnerProfileValidationDiagnostics, ownerProfileAppearanceSchema, ownerProfileUpdateSchema } from "@/lib/validation/owner";
import { MissingD1BindingError } from "@/lib/db/client";
import { deleteMediaObject, getMediaObject, mediaUrlForKey, parseMediaKey, parseOwnedProfileMediaUrl } from "@/lib/storage/r2";
import { hasStagedPortfolioMedia, hasStagedPaymentMedia, listPortfolioProjects, removeStagedPaymentMedia } from "@/lib/db/portfolio";
import { hasActiveStagedMedia } from "@/lib/db/staged-media";
import { readBoundedJson } from "@/lib/security/bounded-json";
import { listOwnerGallery, getStagedGalleryMedia } from "@/lib/db/gallery";
function safeDatabaseError(error: any) {
    const redact = (value: any, maxLength: any) => value.slice(0, maxLength).replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]").replace(/(?:^|\s)(?:Bearer|Basic)\s+[^\s,;]+/gi, " [redacted-authorization]").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]").replace(/profiles\/[A-Za-z0-9_-]+\/(?:portfolio|profile|cover|business-logo|payment-qr|gallery|resume)\/[A-Za-z0-9_.-]+/gi, "[redacted-media-key]").replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted-token]");
    const entries: Array<{ name: any; code: string | number | null; message: any; stack: any }> = [];
    const seen = new Set();
    const visit = (current: any, depth: any) => {
        if (current == null || depth > 4 || seen.has(current)) return;
        if (typeof current === "object") seen.add(current);
        const item = typeof current === "object" ? current : {};
        const name = typeof item.name === "string" && /^[A-Za-z][A-Za-z0-9_]{0,60}$/.test(item.name) ? item.name : depth === 0 ? "UnknownError" : "Error";
        const rawCode = item.code ?? item.errno ?? item.errorCode;
        const code = typeof rawCode === "number" || typeof rawCode === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(rawCode) ? rawCode : null;
        const rawMessage = current instanceof Error ? current.message : typeof item.message === "string" ? item.message : typeof current === "string" ? current : "[no message]";
        const rawStack = current instanceof Error ? current.stack : typeof item.stack === "string" ? item.stack : null;
        entries.push({ name, code, message: redact(rawMessage, 1600), stack: rawStack ? redact(rawStack, 6000) : null });
        if (item.cause !== undefined) visit(item.cause, depth + 1);
        if (current instanceof AggregateError) for (const nested of current.errors)visit(nested, depth + 1);
    };
    visit(error, 0);
    const root = entries[0] ?? { name: "UnknownError", code: null, message: "[no message]", stack: null };
    const messages = entries.map((entry) => entry.message).join("\n");
    const category = /CHECK constraint failed/i.test(messages) ? "check_constraint" : /NOT NULL constraint failed/i.test(messages) ? "not_null_constraint" : /FOREIGN KEY constraint failed/i.test(messages) ? "foreign_key_constraint" : /UNIQUE constraint failed/i.test(messages) ? "unique_constraint" : /no such column|no such table/i.test(messages) ? "schema_mismatch" : /too many SQL variables/i.test(messages) ? "sql_binding_limit" : "other";
    return { ...root, category, causes: entries.slice(1) };
}
export async function PUT(request: any) {
    const body = await readBoundedJson(request, 2 * 1024 * 1024);
    if (!body.ok) return NextResponse.json({ success: false, error: body.tooLarge ? "Profile details are too large." : "Invalid profile details." }, { status: body.tooLarge ? 413 : 400, headers: OWNER_NO_STORE_HEADERS });
    const parsed = ownerProfileUpdateSchema.safeParse(body.value);
    if (!parsed.success) {
        console.warn("[owner-profile-save] request validation failed", { issues: getOwnerProfileValidationDiagnostics(parsed.error) });
        return NextResponse.json({ success: false, error: "Invalid profile details." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
    }
    const session = await requireOwnerRequest(request, parsed.data.cardId);
    if (session instanceof NextResponse) return session;
    let operation = "load_profile";
    const resumeKey = parsed.data.profile.resume?.storageKey;
    if (resumeKey && !resumeKey.startsWith(`profiles/${session.cardId}/resume/`)) return NextResponse.json({ success: false, error: "Invalid résumé reference." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
    try {
        const before = await getProfileByCardId(session.cardId);
        operation = "validate_profile_media";
        const profileMedia: Array<{ kind: "profile" | "cover" | "business-logo"; value: string | null | undefined }> = [
            { kind: "profile", value: parsed.data.profile.profileImageUrl === undefined ? before?.profileImageUrl : parsed.data.profile.profileImageUrl },
            { kind: "cover", value: parsed.data.profile.coverImageUrl === undefined ? before?.coverImageUrl : parsed.data.profile.coverImageUrl },
            { kind: "business-logo", value: parsed.data.profile.businessLogoUrl === undefined ? before?.businessLogoUrl : parsed.data.profile.businessLogoUrl }
        ];
        for (const { kind, value } of profileMedia){
            const currentValue = kind === "profile" ? before?.profileImageUrl : kind === "cover" ? before?.coverImageUrl : before?.businessLogoUrl;
            if (!value || value === currentValue || !value.startsWith("/api/media/")) continue;
            const storageKey = parseOwnedProfileMediaUrl(value, session.cardId, kind);
            if (!storageKey) return NextResponse.json({ success: false, error: "Invalid profile media reference." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
            if (!await hasActiveStagedMedia(session.cardId, storageKey, kind)) return NextResponse.json({ success: false, error: "Uploaded profile image is no longer available. Please upload it again." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
            if (!await getMediaObject(storageKey)) return NextResponse.json({ success: false, error: "Uploaded profile image was not found." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
        }
        operation = "validate_christmas_media";
        const christmasPhoto = parsed.data.profile.christmas?.photoUrl ?? null;
        if (christmasPhoto && christmasPhoto !== (before?.christmas?.photoUrl ?? null)) {
            const storageKey = parseOwnedProfileMediaUrl(christmasPhoto, session.cardId, "christmas");
            if (!storageKey) return NextResponse.json({ success: false, error: "Invalid Christmas photo reference." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
            if (!await hasActiveStagedMedia(session.cardId, storageKey, "profile") || !await getMediaObject(storageKey)) return NextResponse.json({ success: false, error: "The Christmas photo upload is no longer available. Please add the photo again." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
        }
        operation = "validate_resume_media";
        if (resumeKey && resumeKey !== before?.resume?.storageKey && (!await hasActiveStagedMedia(session.cardId, resumeKey, "resume") || !await getMediaObject(resumeKey))) return NextResponse.json({ success: false, error: "Résumé upload was not found. Please upload it again." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
        operation = "validate_payment_media";
        const paymentConfig = parsed.data.profile.receivePayments;
        if (paymentConfig) {
            const seen = new Set();
            for (const method of paymentConfig.methods){
                const media = parseMediaKey(method.storageKey);
                if (!media || media.cardId !== session.cardId || media.kind !== "payment-qr" || method.imageUrl !== mediaUrlForKey(method.storageKey) || seen.has(method.method)) return NextResponse.json({ success: false, error: "Invalid payment QR reference." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
                seen.add(method.method);
                const current = before?.receivePayments?.methods.find((item) => item.method === method.method);
                const staged = await hasStagedPaymentMedia(method.storageKey, session.cardId);
                if (staged && !await hasActiveStagedMedia(session.cardId, method.storageKey, "payment-qr")) return NextResponse.json({ success: false, error: "Payment QR upload expired. Please upload it again." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
                if ((staged || current?.storageKey === method.storageKey) && !await getMediaObject(method.storageKey)) return NextResponse.json({ success: false, error: "Payment QR upload was not found." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
                if (!staged && current?.storageKey !== method.storageKey) return NextResponse.json({ success: false, error: "Payment QR upload was not found." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
            }
        }
        if (parsed.data.portfolio) {
            operation = "validate_portfolio_media";
            const existingPortfolio = await listPortfolioProjects(before!.id);
            const existingKeys = new Set(existingPortfolio.flatMap((project) => project.images.map((image) => image.storageKey)));
            const existingUrls = new Map(existingPortfolio.flatMap((project) => project.images.map((image) => [
                        image.storageKey,
                        image.imageUrl
                    ])));
            for (const project of parsed.data.portfolio)for (const image of project.images){
                const media = parseMediaKey(image.storageKey);
                const canonicalUrl = mediaUrlForKey(image.storageKey);
                const currentUrl = existingUrls.get(image.storageKey);
                const preservesLegacyUrl = existingKeys.has(image.storageKey) && (currentUrl === image.imageUrl || !currentUrl && !image.imageUrl);
                if (!media || media.cardId !== session.cardId || media.kind !== "portfolio" || image.imageUrl !== canonicalUrl && !preservesLegacyUrl) return NextResponse.json({ success: false, error: "Invalid portfolio media reference." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
                if (!existingKeys.has(image.storageKey) && (!await hasStagedPortfolioMedia(image.storageKey, session.cardId) || !await hasActiveStagedMedia(session.cardId, image.storageKey, "portfolio") || !await getMediaObject(image.storageKey))) return NextResponse.json({ success: false, error: "A staged portfolio image was not found." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
            }
        }
        if (parsed.data.gallery) {
            operation = "validate_gallery_media";
            const existingAlbums = await listOwnerGallery(session.cardId);
            const existingById = new Map(existingAlbums.flatMap((album) => album.photos.map((photo) => [
                        photo.id,
                        { albumId: album.id, storageKey: photo.storageKey }
                    ])));
            for (const album of parsed.data.gallery)for (const photo of album.photos){
                const media = parseMediaKey(photo.storageKey);
                if (!media || media.cardId !== session.cardId || media.kind !== "gallery" || photo.imageUrl !== mediaUrlForKey(photo.storageKey)) return NextResponse.json({ success: false, error: "Invalid Gallery photo reference." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
                const previous = existingById.get(photo.id);
                if (previous && previous.albumId !== album.id) return NextResponse.json({ success: false, error: "Move a photo by adding it to the destination album again." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
                if (previous?.storageKey === photo.storageKey) continue;
                if (!await getStagedGalleryMedia(session.cardId, photo.storageKey) || !await hasActiveStagedMedia(session.cardId, photo.storageKey, "gallery") || !await getMediaObject(photo.storageKey)) return NextResponse.json({ success: false, error: "A Gallery photo upload is missing or expired. Please upload it again." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
            }
        }
        operation = "commit_profile_portfolio_d1_batch";
        const result = await saveOwnerProfile(session.cardId, parsed.data.profile, parsed.data.socialLinks, session.sessionId, undefined, { portfolio: parsed.data.portfolio, gallery: parsed.data.gallery, expectedUpdatedAt: parsed.data.expectedUpdatedAt });
        await Promise.all((parsed.data.profile.receivePayments?.methods ?? []).map((method) => removeStagedPaymentMedia(method.storageKey, session.cardId).catch(() => undefined)));
        operation = "cleanup_replaced_media";
        // Only now that the committed profile no longer points at it: when the
        // owner replaced or removed the résumé, the object it used to reference
        // is unreachable, so drop it. Deleting before the commit would leave a
        // saved profile pointing at a missing file if the save then failed, and
        // a failure here only leaves an orphan, so it must not fail the save.
        if (before?.resume?.storageKey && before.resume.storageKey !== resumeKey) {
            await deleteMediaObject(before.resume.storageKey).catch(() => undefined);
        }
        return NextResponse.json({
            success: true,
            profile: { updatedAt: result.profile.updatedAt, profileStatus: result.profile.profileStatus },
            socialLinks: result.socialLinks,
            portfolio: result.portfolio.map((project) => ({
                    id: project.id,
                    title: project.title,
                    category: project.category,
                    description: project.description,
                    projectDate: project.projectDate,
                    externalUrl: project.externalUrl,
                    featured: project.featured,
                    sortOrder: project.sortOrder,
                    images: project.images.map((image) => ({ id: image.id, imageUrl: image.imageUrl, storageKey: image.storageKey, altText: image.altText, sortOrder: image.sortOrder, adjustment: image.adjustment }))
                })),
            gallery: result.gallery
        }, { headers: OWNER_NO_STORE_HEADERS });
    } catch (error) {
        const safeError = safeDatabaseError(error);
        console.error("[owner-profile-save] operation failed", { operation, errorName: safeError.name, errorCode: safeError.code, errorCategory: safeError.category, errorMessage: safeError.message, errorStack: safeError.stack, errorCauses: safeError.causes });
        if (error instanceof ConcurrentProfileUpdateError) return NextResponse.json({ success: false, error: error.message }, { status: 409, headers: OWNER_NO_STORE_HEADERS });
        if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Profile service unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
        return NextResponse.json({ success: false, error: "Unable to save profile." }, { status: 500, headers: OWNER_NO_STORE_HEADERS });
    }
}
export async function PATCH(request: any) {
    const body = await readBoundedJson(request, 1024);
    if (!body.ok) return NextResponse.json({ success: false, error: "Invalid appearance setting." }, { status: body.tooLarge ? 413 : 400, headers: OWNER_NO_STORE_HEADERS });
    const parsed = ownerProfileAppearanceSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid appearance setting." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
    const session = await requireOwnerRequest(request);
    if (session instanceof NextResponse) return session;
    try {
        await updateProfileAppearance(session.cardId, parsed.data.appearanceMode, session.sessionId);
        return NextResponse.json({ success: true, appearanceMode: parsed.data.appearanceMode }, { headers: OWNER_NO_STORE_HEADERS });
    } catch (error) {
        if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Profile service unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
        return NextResponse.json({ success: false, error: "Unable to save appearance." }, { status: 500, headers: OWNER_NO_STORE_HEADERS });
    }
}
