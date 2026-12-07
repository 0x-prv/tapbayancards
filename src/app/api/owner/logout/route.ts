import { NextRequest, NextResponse } from "next/server";
import { clearOwnerSessionCookie, revokeOwnerSession, OWNER_SESSION_COOKIE } from "@/lib/auth/owner-session";
import { OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(OWNER_SESSION_COOKIE)?.value; await revokeOwnerSession(token);
  const response = NextResponse.json({ success: true }, { headers: OWNER_NO_STORE_HEADERS }); clearOwnerSessionCookie(response, request.url); return response;
}
