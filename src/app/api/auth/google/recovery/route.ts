import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { recoverGoogleOwnerSession, listGoogleRecoveryCards } from "@/lib/auth/google-oauth";
import { setOwnerSessionCookie } from "@/lib/auth/owner-session";
import { readBoundedJson } from "@/lib/security/bounded-json";

const GRANT_COOKIE = "tapbayan_google_recovery";
export async function GET(request: NextRequest) {
  const grant = request.cookies.get(GRANT_COOKIE)?.value;
  if (!grant) return NextResponse.json({ success: false, error: "Google recovery session expired." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
  try {
    const cards = await listGoogleRecoveryCards(grant);
    if (!cards) return NextResponse.json({ success: false, error: "Google recovery session expired." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true, cards: cards.map((card, index) => ({ index, label: card.public_slug ? `/card/${card.public_slug}` : `Card ${index + 1}` })) }, { headers: OWNER_NO_STORE_HEADERS });
  } catch { return NextResponse.json({ success: false, error: "Google recovery is temporarily unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS }); }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: OWNER_NO_STORE_HEADERS });
  const grant = request.cookies.get(GRANT_COOKIE)?.value;
  const bounded = await readBoundedJson(request, 1_024);
  const body = bounded.ok ? bounded.value as { index?: unknown } | null : null;
  if (!grant || !body || !Number.isSafeInteger(body.index) || (body.index as number) < 0) return NextResponse.json({ success: false, error: "Choose a card to continue." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
  try {
    const cards = await listGoogleRecoveryCards(grant);
    const selected = cards?.[body.index as number];
    if (!selected) return NextResponse.json({ success: false, error: "Google recovery session expired." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
    const session = await recoverGoogleOwnerSession(grant, selected.card_id);
    if (!session) return NextResponse.json({ success: false, error: "Google recovery session expired." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
    const response = NextResponse.json({ success: true, slug: session.publicSlug }, { headers: OWNER_NO_STORE_HEADERS });
    // response.cookies.set rewrites every Set-Cookie header, so the grant is
    // cleared first and the owner session cookie is appended after it.
    response.cookies.set(GRANT_COOKIE, "", { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: 0 });
    setOwnerSessionCookie(response, session.token, request.url);
    return response;
  } catch { return NextResponse.json({ success: false, error: "Google recovery is temporarily unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS }); }
}
