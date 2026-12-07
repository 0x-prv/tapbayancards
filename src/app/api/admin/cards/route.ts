import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest, NO_STORE_HEADERS } from "@/lib/auth/admin-guard";
import { idempotencyKeySchema, cardListQuerySchema, provisioningInputSchema } from "@/lib/validation/cards";
import { listCardDirectory, provisionCards, ProvisioningIdempotencyConflictError } from "@/lib/db/cards";
import { MissingD1BindingError } from "@/lib/db/client";

export async function GET(request: NextRequest) {
  const auth = await requireAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const parsed = cardListQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid card directory filters." }, { status: 400, headers: NO_STORE_HEADERS });
  try {
    const directory = await listCardDirectory(parsed.data);
    return NextResponse.json({ success: true, ...directory }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Unable to load cards." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminRequest(request);
  if (auth instanceof NextResponse) return auth;
  const idempotencyKey = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key"));
  const input = provisioningInputSchema.safeParse(await request.json().catch(() => null));
  if (!idempotencyKey.success || !input.success) return NextResponse.json({ success: false, error: "Invalid provisioning request." }, { status: 400, headers: NO_STORE_HEADERS });
  try {
    const result = await provisionCards(auth.userId, input.data, idempotencyKey.data);
    return NextResponse.json({ success: true, replayed: result.replayed, urlsAvailable: result.provisioned.length > 0, warning: result.replayed ? "This request was already completed. Original NFC URLs cannot be recovered." : "Save or write these NFC URLs before leaving this page. They cannot be recovered later.", cards: result.provisioned }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    if (error instanceof ProvisioningIdempotencyConflictError) return NextResponse.json({ success: false, error: error.message }, { status: 409, headers: NO_STORE_HEADERS });
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Database service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Unable to provision cards." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
