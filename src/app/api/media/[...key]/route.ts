import { NextResponse } from "next/server";
import { getCardById } from "@/lib/db/cards";
import { getProfileByCardId } from "@/lib/db/profiles";
import { getPortfolioImageByStorageKey, getPortfolioProjectById, getPortfolioProjectImageByStorageKey } from "@/lib/db/portfolio";
import { hasStagedPaymentMedia } from "@/lib/db/portfolio";
import { MissingD1BindingError } from "@/lib/db/client";
import { getMediaObject, mediaUrlForKey, parseMediaKey, MissingR2BindingError } from "@/lib/storage/r2";
import { MEDIA_HEADERS, NO_STORE_HEADERS } from "@/lib/security/headers";
import { requireOwnerRequest } from "@/lib/auth/owner-guard";
import { isProfileSectionEnabled } from "@/lib/profile-sections";
import { isPaymentQrPubliclyEnabled, isPaymentQrShownForChristmas } from "@/lib/payment-qr-access";
import { getGalleryPhotoByStorageKey, getStagedGalleryMedia } from "@/lib/db/gallery";
export async function GET(_request: any, context: any) {
    const { key: segments } = await context.params;
    const storageKey = segments.join("/");
    const parsed = parseMediaKey(storageKey);
    const responseHeaders = parsed?.kind === "payment-qr" || parsed?.kind === "gallery" ? { ...MEDIA_HEADERS, ...NO_STORE_HEADERS } : MEDIA_HEADERS;
    if (!parsed || parsed.kind === "resume") return new NextResponse(null, { status: 404, headers: responseHeaders });
    try {
        // Every lookup this request needs that depends only on the key runs in one
        // parallel D1 round trip; the access checks below are unchanged.
        const [card, profile, galleryPhoto] = await Promise.all([
            getCardById(parsed.cardId),
            getProfileByCardId(parsed.cardId),
            parsed.kind === "gallery" ? getGalleryPhotoByStorageKey(storageKey) : Promise.resolve(null),
        ]);
        if (!card || card.status !== "active") return new NextResponse(null, { status: 404, headers: responseHeaders });
        if (!profile) return new NextResponse(null, { status: 404, headers: responseHeaders });
        if (parsed.kind === "payment-qr") {
            const publiclyEnabled = isPaymentQrPubliclyEnabled(profile.receivePayments, storageKey) || isPaymentQrShownForChristmas(profile.christmas, profile.receivePayments, storageKey);
            let ownerOnly = false;
            if (!publiclyEnabled) {
                const owner = await requireOwnerRequest(_request, profile.cardId);
                if (owner instanceof NextResponse) return new NextResponse(null, { status: 404, headers: responseHeaders });
                const configured = profile.receivePayments?.methods.some((item) => item.storageKey === storageKey);
                if (!configured && !await hasStagedPaymentMedia(storageKey, profile.cardId)) return new NextResponse(null, { status: 404, headers: responseHeaders });
                ownerOnly = true;
            }
            const object = await getMediaObject(storageKey);
            if (!object) return new NextResponse(null, { status: 404, headers: responseHeaders });
            const headers = new Headers(ownerOnly ? { "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", Vary: "Cookie", "X-Content-Type-Options": "nosniff" } : responseHeaders);
            if (object.httpMetadata?.contentType) headers.set("Content-Type", object.httpMetadata.contentType);
            return new NextResponse(object.body, { headers });
        }
        // Gallery photos can be replaced in place, so like payment QR codes they
        // answer from their own branch and are never cached; an owner-only read
        // is additionally marked private and varied on the session cookie.
        if (parsed.kind === "gallery") {
            const photo = galleryPhoto;
            const staged = !photo && await getStagedGalleryMedia(profile.cardId, storageKey);
            const publicAccess = Boolean(photo && photo.cardId === profile.cardId && isProfileSectionEnabled(profile, "gallery"));
            if (!publicAccess) {
                const owner = await requireOwnerRequest(_request, profile.cardId);
                if (owner instanceof NextResponse || !photo && !staged) return new NextResponse(null, { status: 404, headers: responseHeaders });
            }
            const object = await getMediaObject(storageKey);
            if (!object) return new NextResponse(null, { status: 404, headers: responseHeaders });
            const headers = new Headers(publicAccess ? responseHeaders : { ...responseHeaders, "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" });
            if (object.httpMetadata?.contentType) headers.set("Content-Type", object.httpMetadata.contentType);
            headers.set("ETag", object.httpEtag);
            return new NextResponse(object.body, { headers });
        }
        let privateOwnerAccess = false;
        if (parsed.kind === "business-logo") {
            if (profile.businessLogoUrl !== mediaUrlForKey(storageKey)) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
            if (!isProfileSectionEnabled(profile, "work-services")) {
                const owner = await requireOwnerRequest(_request, profile.cardId);
                if (owner instanceof NextResponse) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
                privateOwnerAccess = true;
            }
        }
        if (parsed.kind === "christmas") {
            // Only the saved Christmas photo is served. Visitors see it while
            // Christmas mode is on; otherwise only the signed-in owner can.
            if (profile.christmas?.photoUrl !== mediaUrlForKey(storageKey)) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
            if (!profile.christmas.enabled) {
                const owner = await requireOwnerRequest(_request, profile.cardId);
                if (owner instanceof NextResponse) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
                privateOwnerAccess = true;
            }
        }
        if (parsed.kind === "profile" && profile.profileImageUrl !== mediaUrlForKey(storageKey)) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
        if (parsed.kind === "cover" && profile.coverImageUrl !== mediaUrlForKey(storageKey)) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
        if (parsed.kind === "portfolio") {
            const portfolio = await getPortfolioProjectImageByStorageKey(storageKey);
            const legacyPortfolio = portfolio ? null : await getPortfolioImageByStorageKey(storageKey);
            const project = portfolio ? await getPortfolioProjectById(portfolio.projectId) : null;
            if ((!project || project.profileId !== profile.id) && (!legacyPortfolio || legacyPortfolio.profileId !== profile.id)) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
            const projectHasPublicContent = Boolean(project?.title.trim() || legacyPortfolio?.title.trim());
            if (!projectHasPublicContent || !isProfileSectionEnabled(profile, "projects")) {
                const owner = await requireOwnerRequest(_request, profile.cardId);
                if (owner instanceof NextResponse) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
                privateOwnerAccess = true;
            }
        }
        const object = await getMediaObject(storageKey);
        if (!object) return new NextResponse(null, { status: 404, headers: MEDIA_HEADERS });
        const headers = new Headers(privateOwnerAccess ? { ...MEDIA_HEADERS, "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", Vary: "Cookie" } : MEDIA_HEADERS);
        if (object.httpMetadata?.contentType) headers.set("Content-Type", object.httpMetadata.contentType);
        if (object.httpMetadata?.contentLanguage) headers.set("Content-Language", object.httpMetadata.contentLanguage);
        if (object.httpMetadata?.contentDisposition) headers.set("Content-Disposition", object.httpMetadata.contentDisposition);
        if (object.httpMetadata?.contentEncoding) headers.set("Content-Encoding", object.httpMetadata.contentEncoding);
        headers.set("ETag", object.httpEtag);
        return new NextResponse(object.body, { headers });
    } catch (error) {
        if (error instanceof MissingD1BindingError || error instanceof MissingR2BindingError) return NextResponse.json({ success: false, error: "Media service unavailable." }, { status: 503, headers: MEDIA_HEADERS });
        return NextResponse.json({ success: false, error: "Unable to load media." }, { status: 500, headers: MEDIA_HEADERS });
    }
}
