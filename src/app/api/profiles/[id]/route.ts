import { NextResponse, type NextRequest } from "next/server";
import { getLivePublicProfileById, serializeLivePublicProfile } from "@/lib/db/public-profile";
import { PUBLIC_JSON_HEADERS } from "@/lib/security/headers";
import { MissingD1BindingError } from "@/lib/db/client";

// Profile data changes at any time and must never be served from a stale cache.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    const live = await getLivePublicProfileById(id);
    // Unknown, unclaimed and revoked cards are indistinguishable from here.
    if (!live) return NextResponse.json({ success: false, error: "Profile not found." }, { status: 404, headers: PUBLIC_JSON_HEADERS });
    return NextResponse.json(serializeLivePublicProfile(live), { headers: PUBLIC_JSON_HEADERS });
  } catch (error) {
    const status = error instanceof MissingD1BindingError ? 503 : 500;
    return NextResponse.json({ success: false, error: "Profile is temporarily unavailable." }, { status, headers: PUBLIC_JSON_HEADERS });
  }
}
