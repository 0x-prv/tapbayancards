import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { setOwnerSessionCookie } from "@/lib/auth/owner-session";
import { MissingD1BindingError } from "@/lib/db/client";
import { isOwnerRecoveryBlocked, recordOwnerRecoveryFailure } from "@/lib/db/owner-recovery-rate-limit";
import { claimOwnerRecoveryToken } from "@/lib/db/owner-recovery";
import { hashToken } from "@/lib/auth/token-hash";
import { ownerRecoverySchema } from "@/lib/validation/owner";
import { readBoundedJson } from "@/lib/security/bounded-json";
function clientAddress(request: any) {
    return request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
export async function POST(request: any) {
    if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: OWNER_NO_STORE_HEADERS });
    const body = await readBoundedJson(request, 1024);
    if (!body.ok) return NextResponse.json({ success: false, error: "That recovery link is invalid or expired." }, { status: body.tooLarge ? 413 : 400, headers: OWNER_NO_STORE_HEADERS });
    const parsed = ownerRecoverySchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ success: false, error: "That recovery link is invalid or expired." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
    const rateKey = await hashToken("owner-recovery|" + clientAddress(request));
    try {
        if (await isOwnerRecoveryBlocked(rateKey)) return NextResponse.json({ success: false, error: "Recovery is temporarily unavailable. Try again later." }, { status: 429, headers: { ...OWNER_NO_STORE_HEADERS, "Retry-After": "900" } });
        const recovery = await claimOwnerRecoveryToken(parsed.data.token);
        if (!recovery) {
            await recordOwnerRecoveryFailure(rateKey);
            return NextResponse.json({ success: false, error: "That recovery link is invalid or expired." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
        }
        const response = NextResponse.json({ success: true, slug: recovery.publicSlug }, { headers: OWNER_NO_STORE_HEADERS });
        setOwnerSessionCookie(response, recovery.ownerToken, request.url);
        return response;
    } catch (error) {
        if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Recovery service unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
        return NextResponse.json({ success: false, error: "Recovery service unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
    }
}
