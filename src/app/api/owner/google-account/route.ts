import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { GoogleOAuthError, logGoogleOAuthFailure } from "@/lib/auth/google-oauth";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { requireDatabase } from "@/lib/db/client";

// Google is one recovery path among several: owner_links and owner_recovery both
// remain available, so disconnecting cannot lock an owner out of their own card.
// The flag stays in the response so the client never has to assume that.
const CAN_DISCONNECT = true;

type GoogleAccountRow = { linked_at: string; verified_email: string | null };

function accountResponse(account: GoogleAccountRow | null) {
  return NextResponse.json(
    { success: true, linked: Boolean(account), linkedAt: account?.linked_at ?? null, email: account?.verified_email ?? null, canDisconnect: CAN_DISCONNECT },
    { headers: OWNER_NO_STORE_HEADERS },
  );
}

export async function GET(request: NextRequest) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) {
    logGoogleOAuthFailure(session.status === 401 || session.status === 403 ? "owner_session" : "database", session.status === 401 || session.status === 403 ? "owner_session_rejected" : "owner_session_lookup_failed");
    return session;
  }
  try {
    // Scoped to the authenticated card, and only to a row that carries a
    // Google-verified email, so an unverified address is never surfaced.
    const account = await requireDatabase()
      .prepare("SELECT linked_at, verified_email FROM google_owner_accounts WHERE card_id = ?1 AND email_verified = 1")
      .bind(session.cardId)
      .first<GoogleAccountRow>();
    return accountResponse(account);
  } catch (error) {
    logGoogleOAuthFailure(error instanceof GoogleOAuthError ? error.stage : "database", error instanceof GoogleOAuthError ? error.code : "google_account_lookup_failed");
    return NextResponse.json({ success: false, error: "Google account status is unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}

export async function DELETE(request: NextRequest) {
  // A state-changing request gets the same origin checks as starting a link:
  // Origin must equal this origin, and a cross-site fetch is refused outright.
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  let requestOrigin = "";
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    // An unparseable request URL leaves requestOrigin empty, which fails below.
  }
  if (!origin || !requestOrigin || origin !== requestOrigin || (fetchSite !== null && fetchSite !== "same-origin") || !isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: OWNER_NO_STORE_HEADERS });
  }
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) {
    logGoogleOAuthFailure(session.status === 401 || session.status === 403 ? "owner_session" : "database", session.status === 401 || session.status === 403 ? "owner_session_rejected" : "owner_session_lookup_failed");
    return session;
  }
  try {
    // Bound to the authenticated card, so one owner can never unlink another's.
    await requireDatabase()
      .prepare("DELETE FROM google_owner_accounts WHERE card_id = ?1")
      .bind(session.cardId)
      .run();
    // Answering with the same shape as GET lets the client re-render from the
    // response instead of refetching and racing its own state.
    return accountResponse(null);
  } catch (error) {
    logGoogleOAuthFailure(error instanceof GoogleOAuthError ? error.stage : "database", error instanceof GoogleOAuthError ? error.code : "google_account_unlink_failed");
    return NextResponse.json({ success: false, error: "Google could not be disconnected." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
