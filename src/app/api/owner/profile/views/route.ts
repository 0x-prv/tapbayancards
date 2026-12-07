import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { MissingD1BindingError } from "@/lib/db/client";
import { getProfileViewStats, setProfileViewVisibility } from "@/lib/db/profile-views";
import { readBoundedJson } from "@/lib/security/bounded-json";

export async function GET(request: NextRequest) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  try {
    const stats = await getProfileViewStats(session.cardId);
    if (!stats) return NextResponse.json({ success: false, error: "Profile views are unavailable." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true, totalViews: stats.totalViews, showProfileViews: stats.showProfileViews }, { headers: OWNER_NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Profile views are unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Profile views are unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}

export async function PATCH(request: NextRequest) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const bounded = await readBoundedJson(request, 1_024);
  const body = bounded.ok ? bounded.value as { showProfileViews?: unknown } | null : null;
  if (!body || typeof body.showProfileViews !== "boolean") return NextResponse.json({ success: false, error: "Choose whether profile views are public." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
  try {
    const saved = await setProfileViewVisibility({ cardId: session.cardId, ownerSessionId: session.sessionId, visible: body.showProfileViews });
    if (!saved) return NextResponse.json({ success: false, error: "Owner authentication required." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true, showProfileViews: body.showProfileViews }, { headers: OWNER_NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Profile settings are unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Profile settings could not be saved." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
