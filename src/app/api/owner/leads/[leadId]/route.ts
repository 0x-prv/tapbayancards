import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { deleteContactLead, getContactLead, setContactLeadRead } from "@/lib/db/contact-exchange";
import { readBoundedJson } from "@/lib/security/bounded-json";
import { leadIdSchema } from "@/lib/validation/contact-exchange";

type RouteContext = { params: Promise<{ leadId: string }> };

async function getLeadId(context: RouteContext): Promise<string | null> {
  const { leadId } = await context.params;
  return leadIdSchema.safeParse(leadId).success ? leadId : null;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const leadId = await getLeadId(context);
  if (!leadId) return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
  try {
    const lead = await getContactLead({ cardId: session.cardId, leadId });
    if (!lead) return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true, lead }, { headers: OWNER_NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: "Contact details are unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const leadId = await getLeadId(context);
  if (!leadId) return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
  const input = await readBoundedJson(request, 1_024);
  if (!input.ok || !input.value || typeof input.value !== "object" || typeof (input.value as { read?: unknown }).read !== "boolean") return NextResponse.json({ success: false, error: "Choose read or unread." }, { status: input.ok ? 400 : input.tooLarge ? 413 : 400, headers: OWNER_NO_STORE_HEADERS });
  try {
    const read = (input.value as { read: boolean }).read;
    const saved = await setContactLeadRead({ cardId: session.cardId, leadId, read });
    if (!saved) return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true, readAt: read ? new Date().toISOString() : null }, { headers: OWNER_NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: "Contact status could not be updated." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const leadId = await getLeadId(context);
  if (!leadId) return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
  try {
    const deleted = await deleteContactLead({ cardId: session.cardId, leadId });
    if (!deleted) return NextResponse.json({ success: false, error: "Contact not found." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true }, { headers: OWNER_NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: "Contact could not be deleted." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
