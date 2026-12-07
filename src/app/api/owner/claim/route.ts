import { NextResponse } from "next/server";
import { setOwnerSessionCookie } from "@/lib/auth/owner-session";
import { OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { claimCard, ClaimConflictError, ClaimRejectedError } from "@/lib/db/owner-claims";
import { MissingD1BindingError } from "@/lib/db/client";
import { ownerClaimSchema } from "@/lib/validation/owner";
import { clearOwnerClaimFailures, isOwnerClaimBlocked, recordOwnerClaimFailure } from "@/lib/db/owner-rate-limit";
import { hashToken } from "@/lib/auth/token-hash";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { readBoundedJson } from "@/lib/security/bounded-json";
export async function POST(request: any) {
    if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: OWNER_NO_STORE_HEADERS });
    const body = await readBoundedJson(request, 64 * 1024);
    if (!body.ok) return NextResponse.json({ success: false, error: body.tooLarge ? "Activation details are too large." : "Complete the required activation fields." }, { status: body.tooLarge ? 413 : 400, headers: OWNER_NO_STORE_HEADERS });
    const parsed = ownerClaimSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ success: false, error: "Complete the required activation fields." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
    const rateKey = await hashToken(`${parsed.data.cardId}|${request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "unknown"}`);
    try {
        if (await isOwnerClaimBlocked(rateKey)) return NextResponse.json({ success: false, error: "Activation is temporarily unavailable. Try again later." }, { status: 429, headers: { ...OWNER_NO_STORE_HEADERS, "Retry-After": "900" } });
        const result = await claimCard(parsed.data);
        await clearOwnerClaimFailures(rateKey);
        const response = NextResponse.json({ success: true, profile: { slug: result.profile.slug } }, { headers: OWNER_NO_STORE_HEADERS });
        setOwnerSessionCookie(response, result.session.token, request.url);
        return response;
    } catch (error) {
        if (error instanceof ClaimRejectedError) {
            try {
                await recordOwnerClaimFailure(rateKey);
            } catch  {}
            return NextResponse.json({ success: false, error: "This card is not available for activation." }, { status: 409, headers: OWNER_NO_STORE_HEADERS });
        }
        if (error instanceof ClaimConflictError) return NextResponse.json({ success: false, error: error.message }, { status: 409, headers: OWNER_NO_STORE_HEADERS });
        if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Activation service unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
        return NextResponse.json({ success: false, error: "Unable to activate this card." }, { status: 500, headers: OWNER_NO_STORE_HEADERS });
    }
}
