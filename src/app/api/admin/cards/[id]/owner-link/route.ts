import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest, NO_STORE_HEADERS } from "@/lib/auth/admin-guard";
import { MissingD1BindingError } from "@/lib/db/client";
import { createOwnerLink, revokeOwnerLink } from "@/lib/db/owner-links";
import { getConfiguredAppOrigin } from "@/lib/nfc/provisioning";
import { appendAuditLog } from "@/lib/db/audit";

type RouteContext = { params: Promise<{ id: string }> };
const headers = { ...NO_STORE_HEADERS, "Referrer-Policy": "no-referrer" };

export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  try {
    const token = await createOwnerLink(id, auth.userId);
    const ownerUrl = new URL(`/owner-link/${encodeURIComponent(token)}`, getConfiguredAppOrigin()).toString();
    await appendAuditLog({ actorType: "admin", actorId: auth.userId, action: "owner_link_generated", entityType: "nfc_card", entityId: id });
    return NextResponse.json({ success: true, ownerUrl }, { headers });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers });
    if (error instanceof Error && error.message === "Only an active, claimed card can have an owner link.") return NextResponse.json({ success: false, error: error.message }, { status: 409, headers });
    return NextResponse.json({ success: false, error: "Unable to create an owner link." }, { status: 500, headers });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  try {
    const revoked = await revokeOwnerLink(id);
    if (revoked) await appendAuditLog({ actorType: "admin", actorId: auth.userId, action: "owner_link_revoked", entityType: "nfc_card", entityId: id });
    return NextResponse.json({ success: true, revoked }, { headers });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers });
    return NextResponse.json({ success: false, error: "Unable to revoke the owner link." }, { status: 500, headers });
  }
}
