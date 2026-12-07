import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest, NO_STORE_HEADERS } from "@/lib/auth/admin-guard";
import { cardStatusSchema } from "@/lib/validation/cards";
import { getCardDirectoryById, InvalidCardStatusTransitionError, transitionCardStatus } from "@/lib/db/cards";
import { listAuditLogs } from "@/lib/db/audit";
import { MissingD1BindingError } from "@/lib/db/client";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  try {
    const card = await getCardDirectoryById(id);
    if (!card) return NextResponse.json({ success: false, error: "Card not found." }, { status: 404, headers: NO_STORE_HEADERS });
    const audit = await listAuditLogs({ entityType: "nfc_card", entityId: id, limit: 50 });
    return NextResponse.json({ success: true, card, audit }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Unable to load card." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  const parsed = cardStatusSchema.safeParse((await request.json().catch(() => null))?.status);
  if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid card status." }, { status: 400, headers: NO_STORE_HEADERS });
  try {
    const card = await transitionCardStatus(id, parsed.data, auth.userId);
    return NextResponse.json({ success: true, card }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof InvalidCardStatusTransitionError) return NextResponse.json({ success: false, error: error.message }, { status: 409, headers: NO_STORE_HEADERS });
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    if (error instanceof Error && error.message === "Card not found.") return NextResponse.json({ success: false, error: "Card not found." }, { status: 404, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Unable to update card." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
