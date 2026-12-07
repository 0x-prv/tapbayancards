import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminRequest, NO_STORE_HEADERS } from "@/lib/auth/admin-guard";
import { appendAuditLog } from "@/lib/db/audit";
import { identifierLockoutKey, unlockIdentifier } from "@/lib/db/admin-rate-limit";
import { MissingD1BindingError, requireDatabase } from "@/lib/db/client";

const unlockSchema = z.object({ identifier: z.string().trim().min(1).max(320) });

// Super-admin only: clears an account-wide admin login lock for one identifier.
export async function POST(request: NextRequest) {
  const auth = await requireAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  if (auth.role !== "super_admin") {
    return NextResponse.json({ success: false, error: "Super-admin access required." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const parsed = unlockSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid identifier." }, { status: 400, headers: NO_STORE_HEADERS });

  try {
    const database = requireDatabase();
    const unlocked = await unlockIdentifier(parsed.data.identifier, database);
    await appendAuditLog({ actorType: "admin", actorId: auth.userId, action: "admin_identifier_unlocked", entityType: "admin_login", metadata: { identifierKey: await identifierLockoutKey(parsed.data.identifier), unlocked }, }, database);
    // The response does not say whether a lock existed, so it cannot be used to probe identifiers.
    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Unable to clear the lock." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
