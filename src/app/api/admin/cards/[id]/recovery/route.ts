import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest, NO_STORE_HEADERS } from "@/lib/auth/admin-guard";
import { MissingD1BindingError } from "@/lib/db/client";
import { createOwnerRecoveryToken } from "@/lib/db/owner-recovery";
import { buildOwnerRecoveryUrl, getConfiguredAppOrigin } from "@/lib/nfc/provisioning";
import { appendAuditLog } from "@/lib/db/audit";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminRequest(_request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  try {
    const recovery = await createOwnerRecoveryToken(id, auth.userId);
    const recoveryUrl = buildOwnerRecoveryUrl(getConfiguredAppOrigin(), recovery.token);
    await appendAuditLog({ actorType: "admin", actorId: auth.userId, action: "owner_recovery_issued", entityType: "nfc_card", entityId: id }, undefined);
    return NextResponse.json({ success: true, recoveryUrl, expiresAt: recovery.expiresAt }, { headers: { ...NO_STORE_HEADERS, "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    if (error instanceof Error && error.message === "Only an active, claimed card can be recovered.") return NextResponse.json({ success: false, error: error.message }, { status: 409, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Unable to create a recovery link." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
