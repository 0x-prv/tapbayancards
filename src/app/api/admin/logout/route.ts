import { NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/db/audit";
import { requireDatabase, MissingD1BindingError } from "@/lib/db/client";
import { revokeAdminSession } from "@/lib/db/admin";
import { clearAdminSessionCookie, getAdminSessionFromToken, hashSessionToken, ADMIN_SESSION_COOKIE } from "@/lib/auth/admin-session";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { NO_STORE_HEADERS } from "@/lib/auth/admin-guard";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: NO_STORE_HEADERS });
  try {
    const database = requireDatabase();
    const rawCookie = request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${ADMIN_SESSION_COOKIE}=`));
    const token = rawCookie ? decodeURIComponent(rawCookie.slice(ADMIN_SESSION_COOKIE.length + 1)) : undefined;
    if (token) {
      const session = await getAdminSessionFromToken(token, database);
      await revokeAdminSession(await hashSessionToken(token), database);
      if (session) await appendAuditLog({ actorType: "admin", actorId: session.user.id, action: "logout", entityType: "admin_session", entityId: session.session.id }, database);
    }
    const response = NextResponse.json({ success: true, redirectTo: "/admin/login" }, { headers: NO_STORE_HEADERS });
    clearAdminSessionCookie(response, request.url);
    return response;
  } catch (error) {
    if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Authentication service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    return NextResponse.json({ success: false, error: "Authentication service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
