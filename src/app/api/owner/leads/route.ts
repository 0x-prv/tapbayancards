import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { InvalidLeadCursorError, listContactLeads } from "@/lib/db/contact-exchange";
import { leadSearchSchema } from "@/lib/validation/contact-exchange";

export async function GET(request: NextRequest) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const searchParsed = leadSearchSchema.safeParse(request.nextUrl.searchParams.get("q") ?? "");
  if (!searchParsed.success) return NextResponse.json({ success: false, error: "Search must be 80 characters or fewer." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
  const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
  try {
    const page = await listContactLeads({ cardId: session.cardId, search: searchParsed.data, cursor });
    return NextResponse.json({ success: true, ...page }, { headers: OWNER_NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof InvalidLeadCursorError) return NextResponse.json({ success: false, error: "This page of contacts is no longer available. Reload the inbox." }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Lead Inbox is temporarily unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
