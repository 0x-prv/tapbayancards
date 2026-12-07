import { NextResponse, type NextRequest } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { createGoogleAuthorization, googleOAuthConfigurationStatus } from "@/lib/auth/google-oauth";
import { allowGoogleRecoveryStart } from "@/lib/db/google-recovery-rate-limit";
import { hashToken } from "@/lib/auth/token-hash";
const OAUTH_STATE_COOKIE = "tapbayan_google_oauth_state";
function authorizationRedirect(url: string, request: NextRequest) {
    const state = new URL(url).searchParams.get("state");
    if (!state) throw new Error("Google authorization state was not created.");
    const response = NextResponse.redirect(url, { headers: OWNER_NO_STORE_HEADERS });
    response.cookies.set(OAUTH_STATE_COOKIE, state, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/api/auth/google", maxAge: 600 });
    return response;
}
export async function GET(request: NextRequest) {
    const purpose = request.nextUrl.searchParams.get("purpose");
    if (purpose === "link") return NextResponse.json({ success: false, error: "Google account linking must be started from your account settings." }, { status: 405, headers: { ...OWNER_NO_STORE_HEADERS, Allow: "POST" } });
    try {
        if (purpose === "recover") {
            const address = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
            const rate = await allowGoogleRecoveryStart(await hashToken(`google-recovery|${address}`));
            if (!rate.allowed) {
                const target = new URL("/recover?google=rate-limited", request.url);
                const response = NextResponse.redirect(target);
                response.headers.set("Retry-After", String(rate.retryAfterSeconds));
                return response;
            }
            const url = await createGoogleAuthorization({ purpose: "recover", returnPath: "/recover" });
            return authorizationRedirect(url, request);
        }
        return NextResponse.json({ success: false, error: "Google sign-in request is invalid." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
    } catch  {
        console.warn("google_oauth_start", { purpose: purpose === "link" ? "link" : "recover", stage: "authorization_setup", ...googleOAuthConfigurationStatus() });
        const target = new URL(purpose === "link" ? "/my-card?section=privacy-security&google=unavailable" : "/recover?google=unavailable", request.url);
        return NextResponse.redirect(target, { headers: OWNER_NO_STORE_HEADERS });
    }
}
export async function POST(request: NextRequest) {
    const origin = request.headers.get("origin");
    const fetchSite = request.headers.get("sec-fetch-site");
    let requestOrigin = "";
    try {
        requestOrigin = new URL(request.url).origin;
    } catch  {}
    if (request.nextUrl.searchParams.get("purpose") !== "link") return NextResponse.json({ success: false, error: "Google account-link request is invalid." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
    if (!origin || !requestOrigin || origin !== requestOrigin || fetchSite !== null && fetchSite !== "same-origin" || !isSameOriginRequest(request)) {
        return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: OWNER_NO_STORE_HEADERS });
    }
    const session = await requireOwnerRequest(request);
    if (session instanceof NextResponse) return session;
    try {
        const authorizationUrl = await createGoogleAuthorization({ purpose: "link", cardId: session.cardId, ownerSessionId: session.sessionId, returnPath: "/my-card?section=privacy-security" });
        const state = new URL(authorizationUrl).searchParams.get("state");
        if (!state) throw new Error("Google authorization state was not created.");
        const response = NextResponse.json({ success: true, authorizationUrl }, { headers: OWNER_NO_STORE_HEADERS });
        response.cookies.set(OAUTH_STATE_COOKIE, state, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/api/auth/google", maxAge: 600 });
        return response;
    } catch  {
        console.warn("google_oauth_start", { purpose: "link", stage: "authorization_setup", ...googleOAuthConfigurationStatus() });
        return NextResponse.json({ success: false, error: "Google sign-in is temporarily unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
    }
}
