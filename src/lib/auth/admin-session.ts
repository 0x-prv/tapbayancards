import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { D1Database } from "@cloudflare/workers-types";
import { getAdminById, getActiveAdminSession } from "../db/admin.ts";
import { createAdminSession } from "../db/admin.ts";
import { requireDatabase } from "../db/client.ts";
import type { AdminSessionRecord, AdminUserRecord } from "../../types/database.ts";
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_TTL_SECONDS } from "./session-cookie.ts";
export { ADMIN_SESSION_COOKIE, ADMIN_SESSION_TTL_SECONDS, setAdminSessionCookie, clearAdminSessionCookie } from "./session-cookie.ts";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function hashSessionToken(token: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));
}

export function createSessionToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export function sessionExpiresAt(): string {
  return new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000).toISOString();
}

export async function createAdminSessionForUser(adminUserId: string, database?: D1Database): Promise<{ token: string; session: AdminSessionRecord }> {
  const token = createSessionToken();
  const session = await createAdminSession({ adminUserId, tokenHash: await hashSessionToken(token), expiresAt: sessionExpiresAt() }, database);
  return { token, session };
}

export async function getAdminSessionFromToken(token: string | undefined, database?: D1Database): Promise<{ user: AdminUserRecord; session: AdminSessionRecord } | null> {
  if (!token) return null;
  const db = requireDatabase(database);
  const session = await getActiveAdminSession(await hashSessionToken(token), db);
  if (!session) return null;
  const user = await getAdminById(session.adminUserId, db);
  if (!user || user.disabledAt) return null;
  return { user, session };
}

export async function getAdminPageSession(database?: D1Database): Promise<{ user: AdminUserRecord; session: AdminSessionRecord } | null> {
  const cookieStore = await cookies();
  return getAdminSessionFromToken(cookieStore.get(ADMIN_SESSION_COOKIE)?.value, database);
}

// Call first in admin pages, before any database read or notFound(), so that
// unauthenticated visitors learn nothing about admin data.
export async function requireAdminPageSession(): Promise<void> {
  const session = await getAdminPageSession();
  if (!session) redirect("/admin/login");
}

