import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getAdminSessionFromToken, ADMIN_SESSION_COOKIE } from "./admin-session.ts";
import { requireDatabase, MissingD1BindingError } from "../db/client.ts";
import { isSameOriginRequest } from "./csrf.ts";
export { isSameOriginRequest } from "./csrf.ts";

export const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" };

export async function requireAdminRequest(request: NextRequest): Promise<{ userId: string; role: string } | NextResponse> {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) && !isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: NO_STORE_HEADERS });
  }
  try {
    const session = await getAdminSessionFromToken(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, requireDatabase());
    if (!session) return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401, headers: NO_STORE_HEADERS });
    return { userId: session.user.id, role: session.user.role };
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Authentication service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Authentication service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
  }
}

