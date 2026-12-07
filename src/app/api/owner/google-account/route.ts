import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { GoogleOAuthError, logGoogleOAuthFailure } from "@/lib/auth/google-oauth";
import { requireDatabase } from "@/lib/db/client";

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
      .first<{ linked_at: string; verified_email: string | null }>();
    return NextResponse.json(
      { success: true, linked: Boolean(account), linkedAt: account?.linked_at ?? null, email: account?.verified_email ?? null },
      { headers: OWNER_NO_STORE_HEADERS },
    );
  } catch (error) {
    logGoogleOAuthFailure(error instanceof GoogleOAuthError ? error.stage : "database", error instanceof GoogleOAuthError ? error.code : "google_account_lookup_failed");
    return NextResponse.json({ success: false, error: "Google account status is unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
