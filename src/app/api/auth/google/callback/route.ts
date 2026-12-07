import { NextRequest, NextResponse } from "next/server";
import { OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import {
  createGoogleRecoveryGrant,
  finishGoogleAuthorization,
  GoogleOAuthOperationError,
  googleOAuthConfigurationStatus,
  type GooglePurpose,
} from "@/lib/auth/google-oauth";

const OAUTH_STATE_COOKIE = "tapbayan_google_oauth_state";
const GRANT_COOKIE = "tapbayan_google_recovery";

// The state cookie is scoped to this route family and lives for one callback,
// so clearing it is part of every exit path.
function clearStateCookie(response: NextResponse, request: NextRequest) {
  response.cookies.set(OAUTH_STATE_COOKIE, "", { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/api/auth/google", maxAge: 0 });
  return response;
}

// Failures reveal nothing beyond the mode the owner was in: a link attempt
// returns to account settings, a recovery attempt to the recovery page.
function failureRedirect(request: NextRequest, purpose: GooglePurpose | null, reason: "failed" | "cancelled" | "already-linked") {
  const target = new URL(purpose === "link" ? "/my-card?section=privacy-security" : "/recover", request.url);
  target.searchParams.set("method", "google");
  target.searchParams.set("google", reason);
  return clearStateCookie(NextResponse.redirect(target, { headers: OWNER_NO_STORE_HEADERS }), request);
}

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state");
  const cookieState = request.cookies.get(OAUTH_STATE_COOKIE)?.value;

  // Binding the state parameter to the cookie set at /start ties the callback
  // to the browser that began the flow, so a replayed URL cannot complete it.
  if (!state || !cookieState || state !== cookieState) return failureRedirect(request, null, "failed");
  if (request.nextUrl.searchParams.get("error")) return failureRedirect(request, null, "cancelled");

  const code = request.nextUrl.searchParams.get("code");
  if (!code) return failureRedirect(request, null, "failed");

  try {
    const result = await finishGoogleAuthorization({ state, code });

    if (result.purpose === "link") {
      const target = new URL(result.returnPath, request.url);
      target.searchParams.set("google", "linked");
      return clearStateCookie(NextResponse.redirect(target, { headers: OWNER_NO_STORE_HEADERS }), request);
    }

    if (!result.cards?.length) return failureRedirect(request, "recover", "failed");

    // Recovery hands the owner a short-lived grant instead of a session: the
    // recovery page still has to pick which card to take ownership of.
    const grant = await createGoogleRecoveryGrant(result.sub);
    const target = new URL(result.returnPath, request.url);
    target.searchParams.set("method", "google");
    const response = clearStateCookie(NextResponse.redirect(target, { headers: OWNER_NO_STORE_HEADERS }), request);
    response.cookies.set(GRANT_COOKIE, grant, { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: 600 });
    return response;
  } catch (error) {
    const purpose = error instanceof GoogleOAuthOperationError ? error.purpose ?? null : null;
    console.warn("google_oauth_callback", {
      purpose: purpose ?? "unknown",
      stage: error instanceof GoogleOAuthOperationError ? error.stage : "callback",
      classification: error instanceof GoogleOAuthOperationError ? error.classification : "unexpected_error",
      ...googleOAuthConfigurationStatus(),
    });
    // One classification names a state the owner can resolve themselves, so it
    // travels back as its own value instead of a generic failure.
    const reason = error instanceof GoogleOAuthOperationError && error.classification === "card_linked_to_different_google_account"
      ? "already-linked"
      : "failed";
    return failureRedirect(request, purpose, reason);
  }
}
