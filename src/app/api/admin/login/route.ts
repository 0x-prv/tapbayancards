import { NextResponse } from "next/server";
import { appendAuditLog } from "@/lib/db/audit";
import { requireDatabase, MissingD1BindingError } from "@/lib/db/client";
import { getAdminByIdentifier } from "@/lib/db/admin";
import { clearLoginFailures, isLoginBlocked, recordLoginFailure } from "@/lib/db/admin-rate-limit";
import { createAdminSessionForUser, setAdminSessionCookie, hashSessionToken } from "@/lib/auth/admin-session";
import { isSameOriginRequest, safeAdminRedirect } from "@/lib/auth/csrf";
import { NO_STORE_HEADERS } from "@/lib/auth/admin-guard";
import { verifyPassword } from "@/lib/auth/passwords";
import { adminLoginSchema } from "@/lib/validation/admin";
import { readBoundedJson } from "@/lib/security/bounded-json";
const INVALID_CREDENTIALS = "Invalid admin credentials.";
function clientAddress(request: any) {
    return request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
async function audit(database: any, action: any, metadata: any) {
    try {
        await appendAuditLog({ actorType: "system", action, entityType: "admin_login", metadata }, database);
    } catch  {
    // Do not expose audit storage details in authentication responses.
    }
}
export async function POST(request: any) {
    if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: NO_STORE_HEADERS });
    const body = await readBoundedJson(request, 4096);
    if (!body.ok) return NextResponse.json({ success: false, error: INVALID_CREDENTIALS }, { status: body.tooLarge ? 413 : 400, headers: NO_STORE_HEADERS });
    const parsed = adminLoginSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ success: false, error: INVALID_CREDENTIALS }, { status: 400, headers: NO_STORE_HEADERS });
    try {
        const database = requireDatabase();
        const keyHash = await hashSessionToken(`${parsed.data.identifier.toLowerCase()}|${clientAddress(request)}`);
        if (await isLoginBlocked(keyHash, database)) {
            await audit(database, "login_rate_limited", { keyHash });
            return NextResponse.json({ success: false, error: INVALID_CREDENTIALS }, { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": "900" } });
        }
        const admin = await getAdminByIdentifier(parsed.data.identifier, database);
        const valid = admin ? await verifyPassword(parsed.data.password, admin.passwordHash) : false;
        if (!admin || !valid) {
            await recordLoginFailure(keyHash, database);
            await audit(database, "login_failed", { keyHash });
            return NextResponse.json({ success: false, error: INVALID_CREDENTIALS }, { status: 401, headers: NO_STORE_HEADERS });
        }
        await clearLoginFailures(keyHash, database);
        const { token } = await createAdminSessionForUser(admin.id, database);
        await audit(database, "login_succeeded", { adminId: admin.id });
        const response = NextResponse.json({ success: true, redirectTo: safeAdminRedirect(parsed.data.next) }, { headers: NO_STORE_HEADERS });
        setAdminSessionCookie(response, token, request.url);
        return response;
    } catch (error) {
        if (error instanceof MissingD1BindingError) return NextResponse.json({ success: false, error: "Authentication service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
        return NextResponse.json({ success: false, error: "Authentication service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    }
}
