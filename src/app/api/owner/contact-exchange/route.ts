import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { setContactExchangeEnabled } from "@/lib/db/contact-exchange";
import { readBoundedJson } from "@/lib/security/bounded-json";

export async function PATCH(request: NextRequest) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const input = await readBoundedJson(request, 1_024);
  if (!input.ok || !input.value || typeof input.value !== "object" || typeof (input.value as { enabled?: unknown }).enabled !== "boolean") {
    return NextResponse.json({ success: false, error: "Choose whether Contact Exchange is enabled." }, { status: input.ok ? 400 : input.tooLarge ? 413 : 400, headers: OWNER_NO_STORE_HEADERS });
  }
  const enabled = (input.value as { enabled: boolean }).enabled;
  try {
    const saved = await setContactExchangeEnabled({ cardId: session.cardId, ownerSessionId: session.sessionId, enabled });
    if (!saved) return NextResponse.json({ success: false, error: "Owner authentication required." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true, enabled }, { headers: OWNER_NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: "Contact Exchange settings could not be saved." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
