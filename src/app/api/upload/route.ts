import { NextResponse, type NextRequest } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { MissingD1BindingError } from "@/lib/db/client";
import { getProfileByCardId, updateProfileCoverImage, updateProfileImage } from "@/lib/db/profiles";
import { registerStagedPortfolioMedia, removeStagedPortfolioMedia, removeUncommittedStagedPortfolioMedia, hasStagedPortfolioMedia, getPortfolioImageByStorageKey, getPortfolioProjectImageByStorageKey, registerStagedPaymentMedia, hasStagedPaymentMedia, removeStagedPaymentMedia } from "@/lib/db/portfolio";
import { reserveOwnerUpload, finishOwnerUploadReservation } from "@/lib/db/upload-rate-limit";
import { registerStagedMedia, removeStagedMedia, hasActiveStagedMedia, StagedMediaCapacityError } from "@/lib/db/staged-media";
import { getMediaExtension, createMediaKey, createResumeKey, deleteMediaObject, mediaUrlForKey, parseMediaKey, putMediaObject, MissingR2BindingError } from "@/lib/storage/r2";
import { portfolioLimits } from "@/lib/validation/upload";
import { readBoundedBody } from "@/lib/security/bounded-json";
import { decodePaymentQrImage, PAYMENT_QR_MAX_BYTES } from "@/lib/validation/payment-qr-image";
import { encodePaymentQrForStorage } from "@/lib/validation/payment-qr-storage";
import { detectGallerySourceFormat, isStructurallyValidJpeg, isStructurallyValidPng, jpegImageDimensions, pngImageDimensions } from "@/lib/validation/gallery-upload";
import { reserveGalleryBatchItem, releaseGalleryBatchItem, setGalleryBatchItemStorage, getStagedGalleryMedia, getGalleryPhotoByStorageKey, removeGalleryBatchItemsByStorage, queueUnreferencedGalleryMedia } from "@/lib/db/gallery";
const PROFILE_MAX_BYTES = 5 * 1024 * 1024;
const COVER_MAX_BYTES = 8 * 1024 * 1024;
const RESUME_MAX_BYTES = 10 * 1024 * 1024;
const CHRISTMAS_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const UPLOAD_REQUEST_MAX_BYTES = 32 * 1024 * 1024 + 128 * 1024;
const IMAGE_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp"
]);
function errorResponse(message: string, status: number) {
    return NextResponse.json({ success: false, error: message }, { status, headers: OWNER_NO_STORE_HEADERS });
}
function stagedCapacityResponse(error: StagedMediaCapacityError) {
    const response = errorResponse("You have several uploads waiting to be saved. Save your changes or try again after pending uploads expire.", 429);
    response.headers.set("Retry-After", String(error.retryAfterSeconds));
    return response;
}
function hasValidImageSignature(bytes: Uint8Array, contentType: string): boolean {
    if (contentType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (contentType === "image/png") return bytes.length >= 8 && bytes.slice(0, 8).every((value: number, index: number) => value === [
            137,
            80,
            78,
            71,
            13,
            10,
            26,
            10
        ][index]);
    if (contentType === "image/webp") return bytes.length >= 12 && new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
    return false;
}
function field(form: FormData, name: string): string {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
}
async function uploadAuthenticated(request: NextRequest, session: { cardId: string; sessionId: string }) {
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    const maxRequestBytes = UPLOAD_REQUEST_MAX_BYTES;
    if (contentLength > maxRequestBytes) return errorResponse("The upload is too large.", 413);
    const boundedBody = await readBoundedBody(request, maxRequestBytes);
    if (!boundedBody.ok) return errorResponse(boundedBody.tooLarge ? "The upload is too large." : "The upload could not be read.", boundedBody.tooLarge ? 413 : 400);
    const uploadBody = new ArrayBuffer(boundedBody.body.byteLength);
    new Uint8Array(uploadBody).set(boundedBody.body);
    const formRequest = new Request(request.url, { method: "POST", headers: request.headers, body: uploadBody });
    const form = await formRequest.formData().catch(() => null);
    const file = form?.get("file");
    const kind = field(form ?? new FormData(), "kind");
    if (kind === "resume") {
        if (!(file instanceof File) || !file.size || file.type !== "application/pdf") return errorResponse("Choose a PDF résumé.", 400);
        if (file.size > RESUME_MAX_BYTES) return errorResponse("Keep your résumé PDF under 10 MB.", 413);
        const profile = await getProfileByCardId(session.cardId);
        if (!profile) return errorResponse("Owner profile is not available.", 404);
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.length < 5 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return errorResponse("The uploaded file is not a valid PDF.", 400);
        const storageKey = createResumeKey(session.cardId);
        try {
            await registerStagedMedia(session.cardId, storageKey, "resume", bytes.byteLength);
            await putMediaObject(storageKey, bytes.buffer, "application/pdf");
            return NextResponse.json({ success: true, kind, storageKey, fileName: file.name.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim().slice(0, 180) || "resume.pdf" }, { headers: OWNER_NO_STORE_HEADERS });
        } catch (error) {
            await deleteMediaObject(storageKey).catch(() => undefined);
            await removeStagedMedia(session.cardId, storageKey).catch(() => undefined);
            if (error instanceof MissingD1BindingError) return errorResponse("Profile service unavailable.", 503);
            if (error instanceof MissingR2BindingError) return errorResponse("Media storage is not configured.", 503);
            if (error instanceof StagedMediaCapacityError) return stagedCapacityResponse(error);
            return errorResponse("Unable to upload résumé PDF.", 500);
        }
    }
    if (kind === "payment-qr") {
        if (!(file instanceof File) || !file.size) return errorResponse("Choose a payment QR image or screenshot.", 400);
        if (file.size > PAYMENT_QR_MAX_BYTES) return errorResponse("Keep each payment QR image under 2 MB.", 413);
        const bytes = new Uint8Array(await file.arrayBuffer());
        let decoded;
        try {
            decoded = await decodePaymentQrImage(bytes);
        } catch (error) {
            return errorResponse(error instanceof Error ? error.message : "This image could not be checked. Choose another PNG or JPEG.", 400);
        }
        let normalizedMimeType = "image/png";
        let key = null;
        try {
            // Store a normalized, metadata-free PNG/JPEG image, never the untrusted original.
            const normalized = encodePaymentQrForStorage(decoded);
            const normalizedBytes = normalized.bytes;
            normalizedMimeType = normalized.mimeType;
            const storageKey = createMediaKey(session.cardId, "payment-qr", normalizedMimeType === "image/png" ? "png" : "jpg");
            key = storageKey;
            await registerStagedMedia(session.cardId, storageKey, "payment-qr", normalizedBytes.byteLength);
            await registerStagedPaymentMedia(session.cardId, storageKey);
            await putMediaObject(storageKey, normalizedBytes.buffer.slice(normalizedBytes.byteOffset, normalizedBytes.byteOffset + normalizedBytes.byteLength), normalizedMimeType);
            return NextResponse.json({ success: true, kind, imageUrl: mediaUrlForKey(storageKey), storageKey }, { headers: OWNER_NO_STORE_HEADERS });
        } catch (error) {
            decoded.data.fill(0);
            if (key) {
                await deleteMediaObject(key).catch(() => undefined);
                await removeStagedMedia(session.cardId, key).catch(() => undefined);
                await removeStagedPaymentMedia(key, session.cardId).catch(() => undefined);
            }
            if (error instanceof Error && error.message.includes("too large after processing")) return errorResponse(error.message, 413);
            if (error instanceof MissingD1BindingError) return errorResponse("Profile service unavailable.", 503);
            if (error instanceof MissingR2BindingError) return errorResponse("Media storage is not configured.", 503);
            if (error instanceof StagedMediaCapacityError) return stagedCapacityResponse(error);
            return errorResponse("Unable to save this QR image. Please try again.", 500);
        } finally{
            decoded.data.fill(0);
        }
    }
    if (kind === "gallery") {
        if (!(file instanceof File) || !file.size) return errorResponse("Choose a photo for your Gallery.", 400);
        if (file.size > 2 * 1024 * 1024) return errorResponse("The processed image must be under 2 MB. Please choose the processed photo.", 413);
        const batchId = field(form ?? new FormData(), "batchId");
        const photoCount = Number(field(form ?? new FormData(), "photoCount"));
        const itemIndex = Number(field(form ?? new FormData(), "itemIndex"));
        if (!/^[A-Za-z0-9_-]{16,80}$/.test(batchId) || !Number.isInteger(photoCount) || photoCount < 1 || photoCount > 20 || !Number.isInteger(itemIndex) || itemIndex < 0 || itemIndex >= photoCount) return errorResponse("This upload batch is invalid. Please select the photos again.", 400);
        let reserved = false;
        let key = null;
        try {
            const slot = await reserveGalleryBatchItem(session.cardId, batchId, photoCount, itemIndex);
            if (slot.existingStorageKey) {
                if (await getStagedGalleryMedia(session.cardId, slot.existingStorageKey)) return NextResponse.json({ success: true, kind, storageKey: slot.existingStorageKey, imageUrl: mediaUrlForKey(slot.existingStorageKey) }, { headers: OWNER_NO_STORE_HEADERS });
                return errorResponse("This photo upload already finished. Please refresh Gallery and try again.", 409);
            }
            if (!slot.reserved) return errorResponse("This upload batch is already being processed or has expired.", 409);
            reserved = true;
            const bytes = new Uint8Array(await file.arrayBuffer());
            const detectedFormat = detectGallerySourceFormat(bytes);
            const jpegDimensions = jpegImageDimensions(bytes);
            const pngDimensions = jpegDimensions ? null : pngImageDimensions(bytes);
            const dimensions = jpegDimensions ?? pngDimensions;
            if (!dimensions || detectedFormat === "jpeg" && !isStructurallyValidJpeg(bytes) || detectedFormat === "png" && !isStructurallyValidPng(bytes) || detectedFormat !== "jpeg" && detectedFormat !== "png") throw new Error("This upload is not a complete, valid JPEG or PNG image. Choose or export a JPEG or PNG photo.");
            if (bytes.byteLength > 2 * 1024 * 1024) throw new Error("The processed image must be under 2 MB. Please choose the processed photo.");
            if (dimensions.width < 1 || dimensions.height < 1 || dimensions.width > 1600 || dimensions.height > 1600 || dimensions.width * dimensions.height > 2560000) throw new Error("This photo was not resized correctly. Please select it again.");
            const mimeType = jpegDimensions ? "image/jpeg" : "image/png";
            key = createMediaKey(session.cardId, "gallery", mimeType === "image/jpeg" ? "jpg" : "png");
            await registerStagedMedia(session.cardId, key, "gallery", bytes.byteLength);
            await putMediaObject(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), mimeType);
            await setGalleryBatchItemStorage(session.cardId, batchId, itemIndex, key);
            return NextResponse.json({ success: true, kind, storageKey: key, imageUrl: mediaUrlForKey(key), width: dimensions.width, height: dimensions.height }, { headers: OWNER_NO_STORE_HEADERS });
        } catch (error) {
            if (key) {
                let objectDeleted = true;
                try {
                    await deleteMediaObject(key);
                } catch  {
                    objectDeleted = false;
                }
                await removeStagedMedia(session.cardId, key).catch(() => undefined);
                if (!objectDeleted && !await getStagedGalleryMedia(session.cardId, key).catch(() => true)) await queueUnreferencedGalleryMedia(session.cardId, key).catch(() => undefined);
            }
            if (reserved) await releaseGalleryBatchItem(session.cardId, batchId, itemIndex).catch(() => undefined);
            if (error instanceof MissingD1BindingError) return errorResponse("Profile service unavailable.", 503);
            if (error instanceof MissingR2BindingError) return errorResponse("Media storage is not configured.", 503);
            if (error instanceof StagedMediaCapacityError) return stagedCapacityResponse(error);
            const message = error instanceof Error && /too large|not a valid|resized correctly|JPEG|PNG/i.test(error.message) ? error.message : "Unable to store this Gallery photo. Check your connection and retry.";
            return errorResponse(message, 400);
        }
    }
    if (kind === "christmas") {
        // The optional photo on the Christmas welcome page. The editor resizes it
        // in the browser first, so only a complete JPEG or PNG of at most 1600 px
        // and 2 MB is accepted. It is staged like a profile photo and becomes
        // visible only after the owner saves Christmas mode with it.
        if (!(file instanceof File) || !file.size) return errorResponse("Choose a photo for your Christmas page.", 400);
        if (file.size > CHRISTMAS_PHOTO_MAX_BYTES) return errorResponse("The processed photo must be under 2 MB. Please choose the photo again.", 413);
        const profile = await getProfileByCardId(session.cardId);
        if (!profile) return errorResponse("Owner profile is not available.", 404);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const detectedFormat = detectGallerySourceFormat(bytes);
        const jpegDimensions = detectedFormat === "jpeg" ? jpegImageDimensions(bytes) : null;
        const pngDimensions = detectedFormat === "png" ? pngImageDimensions(bytes) : null;
        const dimensions = jpegDimensions ?? pngDimensions;
        if (!dimensions || detectedFormat === "jpeg" && !isStructurallyValidJpeg(bytes) || detectedFormat === "png" && !isStructurallyValidPng(bytes)) return errorResponse("This upload is not a complete, valid JPEG or PNG image. Choose or export a JPEG or PNG photo.", 400);
        if (bytes.byteLength > CHRISTMAS_PHOTO_MAX_BYTES) return errorResponse("The processed photo must be under 2 MB. Please choose the photo again.", 413);
        if (dimensions.width < 1 || dimensions.height < 1 || dimensions.width > 1600 || dimensions.height > 1600 || dimensions.width * dimensions.height > 2560000) return errorResponse("This photo was not resized correctly. Please select it again.", 400);
        const mimeType = jpegDimensions ? "image/jpeg" : "image/png";
        const key = createMediaKey(session.cardId, "christmas", mimeType === "image/jpeg" ? "jpg" : "png");
        try {
            await registerStagedMedia(session.cardId, key, "profile", bytes.byteLength);
            await putMediaObject(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), mimeType);
            return NextResponse.json({ success: true, kind, imageUrl: mediaUrlForKey(key), storageKey: key }, { headers: OWNER_NO_STORE_HEADERS });
        } catch (error) {
            await deleteMediaObject(key).catch(() => undefined);
            await removeStagedMedia(session.cardId, key).catch(() => undefined);
            if (error instanceof MissingD1BindingError) return errorResponse("Profile service unavailable.", 503);
            if (error instanceof MissingR2BindingError) return errorResponse("Media storage is not configured.", 503);
            if (error instanceof StagedMediaCapacityError) return stagedCapacityResponse(error);
            return errorResponse("Unable to save this photo. Please try again.", 500);
        }
    }
    if (!(file instanceof File) || !file.size || !IMAGE_TYPES.has(file.type) || kind !== "profile" && kind !== "cover" && kind !== "portfolio" && kind !== "business-logo") return errorResponse("Choose a supported JPG, PNG, or WEBP image.", 400);
    const maxBytes = kind === "profile" || kind === "business-logo" ? PROFILE_MAX_BYTES : kind === "cover" ? COVER_MAX_BYTES : portfolioLimits.maxImageBytes;
    if (file.size > maxBytes) return errorResponse("Keep this image under " + (kind === "profile" ? "5" : "8") + " MB.", 413);
    const profile = await getProfileByCardId(session.cardId);
    if (!profile) return errorResponse("Owner profile is not available.", 404);
    const extension = getMediaExtension(file.type);
    if (!extension) return errorResponse("Unsupported image type.", 400);
    const key = createMediaKey(session.cardId, kind, extension);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasValidImageSignature(bytes, file.type)) return errorResponse("The uploaded file is not a valid image.", 400);
    try {
        const mediaKind = kind;
        await registerStagedMedia(session.cardId, key, mediaKind, bytes.byteLength);
        if (kind === "portfolio") await registerStagedPortfolioMedia(session.cardId, key);
        await putMediaObject(key, bytes.buffer, file.type);
        const imageUrl = mediaUrlForKey(key);
        if (kind === "portfolio") {
            return NextResponse.json({ success: true, kind, imageUrl, storageKey: key }, { headers: OWNER_NO_STORE_HEADERS });
        }
        if (kind === "profile" || kind === "cover" || kind === "business-logo") {
            // Profile and cover uploads are staged only. The owner profile save writes
            // the image URL and crop metadata together, so failed saves never replace
            // the published image or destroy its existing R2 object.
            return NextResponse.json({ success: true, kind, imageUrl, storageKey: key }, { headers: OWNER_NO_STORE_HEADERS });
        }
        return errorResponse("Unsupported image operation.", 400);
    } catch (error) {
        await deleteMediaObject(key).catch(() => undefined);
        await removeStagedMedia(session.cardId, key).catch(() => undefined);
        if (kind === "portfolio") await removeStagedPortfolioMedia(key, session.cardId).catch(() => undefined);
        if (error instanceof MissingD1BindingError) return errorResponse("Profile service unavailable.", 503);
        if (error instanceof MissingR2BindingError) return errorResponse("Media storage is not configured.", 503);
        if (error instanceof StagedMediaCapacityError) return stagedCapacityResponse(error);
        return errorResponse("Unable to save this image.", 500);
    }
}
export async function POST(request: NextRequest) {
    const session = await requireOwnerRequest(request);
    if (session instanceof NextResponse) return session;
    let reservation;
    try {
        const rate = await reserveOwnerUpload(session.cardId);
        reservation = rate.reservation;
        if (!reservation) {
            const response = errorResponse("Too many uploads in a short time. Please wait and try again.", 429);
            response.headers.set("Retry-After", String(rate.retryAfterSeconds));
            return response;
        }
    } catch  {
        return errorResponse("Upload service is temporarily unavailable. Please try again.", 503);
    }
    let response;
    try {
        response = await uploadAuthenticated(request, session);
    } catch  {
        response = errorResponse("Your upload was interrupted. Please try again.", 500);
    }
    try {
        await finishOwnerUploadReservation(reservation, response.status >= 200 && response.status < 300);
    } catch  {
        if (response.status >= 200 && response.status < 300) return errorResponse("Your upload was interrupted. Please try again.", 503);
    }
    return response;
}
export async function DELETE(request: NextRequest) {
    const session = await requireOwnerRequest(request);
    if (session instanceof NextResponse) return session;
    const bounded = await readBoundedBody(request, 2048);
    let body = null;
    if (bounded.ok) {
        try {
            body = JSON.parse(new TextDecoder().decode(bounded.body));
        } catch  {
            return errorResponse("Invalid media reference.", 400);
        }
    } else return errorResponse("Invalid media reference.", bounded.tooLarge ? 413 : 400);
    const storageKey = typeof body?.storageKey === "string" ? body.storageKey : "";
    const parsed = parseMediaKey(storageKey);
    if (!parsed || parsed.cardId !== session.cardId) return errorResponse("Invalid media reference.", 400);
    try {
        const profile = await getProfileByCardId(session.cardId);
        if (!profile) return errorResponse("Owner profile is not available.", 404);
        if (parsed.kind === "profile" || parsed.kind === "cover") {
            const currentImageUrl = parsed.kind === "profile" ? profile.profileImageUrl : profile.coverImageUrl;
            if (currentImageUrl !== mediaUrlForKey(storageKey)) return errorResponse("That image is not the active profile image.", 404);
            if (parsed.kind === "profile") await updateProfileImage(session.cardId, null, session.sessionId);
            else await updateProfileCoverImage(session.cardId, null, session.sessionId);
            await deleteMediaObject(storageKey).catch(() => undefined);
        } else if (parsed.kind === "business-logo") {
            return errorResponse("Business logo changes are saved with the owner profile.", 409);
        } else if (parsed.kind === "payment-qr") {
            if (!await hasStagedPaymentMedia(storageKey, session.cardId)) return errorResponse("That QR image is not staged for this card.", 404);
            await removeStagedPaymentMedia(storageKey, session.cardId);
            try {
                await deleteMediaObject(storageKey);
            } catch (error) {
                await registerStagedPaymentMedia(session.cardId, storageKey).catch(() => undefined);
                throw error;
            }
        } else if (parsed.kind === "christmas") {
            if (profile.christmas?.photoUrl === mediaUrlForKey(storageKey)) return errorResponse("The saved Christmas photo is changed by saving Christmas mode.", 409);
            if (!await hasActiveStagedMedia(session.cardId, storageKey, "profile")) return errorResponse("Staged Christmas photo was not found.", 404);
            await removeStagedMedia(session.cardId, storageKey);
            try {
                await deleteMediaObject(storageKey);
            } catch (error) {
                await registerStagedMedia(session.cardId, storageKey, "profile", 0).catch(() => undefined);
                throw error;
            }
        } else if (parsed.kind === "resume") {
            return errorResponse("Résumé files are managed through the owner profile.", 409);
        } else if (parsed.kind === "gallery") {
            if (await getGalleryPhotoByStorageKey(storageKey)) return errorResponse("Published Gallery photos can only be removed by saving the Gallery.", 409);
            if (!await getStagedGalleryMedia(session.cardId, storageKey)) return errorResponse("Staged Gallery photo was not found.", 404);
            await removeStagedMedia(session.cardId, storageKey);
            await removeGalleryBatchItemsByStorage(storageKey, session.cardId).catch(() => undefined);
            try {
                await deleteMediaObject(storageKey);
            } catch (error) {
                try {
                    await registerStagedMedia(session.cardId, storageKey, "gallery", 0);
                } catch  {
                    if (!await getStagedGalleryMedia(session.cardId, storageKey).catch(() => true)) await queueUnreferencedGalleryMedia(session.cardId, storageKey).catch(() => undefined);
                }
                throw error;
            }
        } else {
            const image = await getPortfolioProjectImageByStorageKey(storageKey);
            const legacyImage = image ? null : await getPortfolioImageByStorageKey(storageKey);
            if (image || legacyImage) return errorResponse("Published portfolio media can only be removed by a committed portfolio save.", 409);
            if (!await hasStagedPortfolioMedia(storageKey, session.cardId)) return errorResponse("Staged portfolio media was not found.", 404);
            if (!await removeUncommittedStagedPortfolioMedia(storageKey, session.cardId)) return errorResponse("Staged portfolio media was not found.", 404);
            try {
                await deleteMediaObject(storageKey);
            } catch (error) {
                await registerStagedPortfolioMedia(session.cardId, storageKey).catch(() => undefined);
                throw error;
            }
        }
        return NextResponse.json({ success: true }, { headers: OWNER_NO_STORE_HEADERS });
    } catch (error) {
        if (error instanceof MissingD1BindingError) return errorResponse("Profile service unavailable.", 503);
        if (error instanceof MissingR2BindingError) return errorResponse("Media storage is not configured.", 503);
        return errorResponse("Unable to remove this image.", 500);
    }
}
