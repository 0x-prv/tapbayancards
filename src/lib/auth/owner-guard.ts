import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getOwnerSessionFromToken, OWNER_SESSION_COOKIE } from "./owner-session.ts";
import { isSameOriginRequest } from "./csrf.ts";
import { requireDatabase, MissingD1BindingError } from "../db/client.ts";

export const OWNER_NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" };

export async function requireOwnerRequest(request: NextRequest, cardId?: string): Promise<{ sessionId: string; cardId: string; expiresAt: string } | NextResponse> {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) && !isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: OWNER_NO_STORE_HEADERS });
  try {
    const session = await getOwnerSessionFromToken(request.cookies.get(OWNER_SESSION_COOKIE)?.value, requireDatabase());
    if (!session) return NextResponse.json({ success: false, error: "Owner authentication required." }, { status: 401, headers: OWNER_NO_STORE_HEADERS });
    if (cardId && session.cardId !== cardId) return NextResponse.json({ success: false, error: "Owner access denied." }, { status: 403, headers: OWNER_NO_STORE_HEADERS });
    return session;
  } catch (error) { if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Owner authentication service unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS }); return NextResponse.json({ success: false, error: "Owner authentication service unavailable." }, { status: 503, headers: OWNER_NO_STORE_HEADERS }); }
}
