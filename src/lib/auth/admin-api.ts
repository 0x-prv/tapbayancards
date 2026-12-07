import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { NO_STORE_HEADERS, requireAdminRequest } from "./admin-guard.ts";

export async function protectedNotImplemented(request: NextRequest): Promise<NextResponse> {
  const authorization = await requireAdminRequest(request);
  if (authorization instanceof NextResponse) return authorization;
  return NextResponse.json({ success: false, error: "This admin API endpoint is not implemented yet." }, { status: 501, headers: NO_STORE_HEADERS });
}
