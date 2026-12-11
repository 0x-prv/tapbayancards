import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { listOwnerReviews } from "@/lib/db/reviews";

export async function GET(request: NextRequest) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  try {
    const result = await listOwnerReviews(session.cardId);
    return NextResponse.json({ success: true, ...result }, { headers: OWNER_NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: "Reviews are temporarily unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
