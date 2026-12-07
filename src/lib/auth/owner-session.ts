import { cookies } from "next/headers.js";
import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase, newDatabaseId } from "../db/client.ts";
import { hashToken } from "./token-hash.ts";

export const OWNER_SESSION_COOKIE = "tapbayan_owner_session";
export const OWNER_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function randomToken(): string { const bytes = crypto.getRandomValues(new Uint8Array(32)); let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, ""); }
export const hashOwnerToken = hashToken;

export type OwnerSession = { sessionId: string; cardId: string; expiresAt: string };

export async function createOwnerSession(cardId: string, database?: D1Database): Promise<{ token: string; session: OwnerSession }> {
  const db = requireDatabase(database); const token = randomToken(); const tokenHash = await hashOwnerToken(token); const id = newDatabaseId(); const expiresAt = new Date(Date.now() + OWNER_SESSION_TTL_SECONDS * 1000).toISOString();
  await db.prepare("INSERT INTO owner_sessions (id, card_id, token_hash, expires_at) VALUES (?1, ?2, ?3, ?4)").bind(id, cardId, tokenHash, expiresAt).run();
  return { token, session: { sessionId: id, cardId, expiresAt } };
}

export async function getOwnerSessionFromToken(token: string | undefined, database?: D1Database): Promise<OwnerSession | null> {
  if (!token) return null; const db = requireDatabase(database); const tokenHash = await hashOwnerToken(token);
  const row = await db.prepare("SELECT s.id AS session_id, s.card_id, s.expires_at FROM owner_sessions s JOIN nfc_cards c ON c.id = s.card_id JOIN owner_credentials oc ON oc.card_id = s.card_id WHERE s.token_hash = ?1 AND s.revoked_at IS NULL AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND c.status = 'active' AND oc.claimed_at IS NOT NULL").bind(tokenHash).first<{ session_id: string; card_id: string; expires_at: string }>();
  return row ? { sessionId: row.session_id, cardId: row.card_id, expiresAt: row.expires_at } : null;
}

export async function revokeOwnerSession(token: string | undefined, database?: D1Database): Promise<void> { if (!token) return; const hash = await hashOwnerToken(token); await requireDatabase(database).prepare("UPDATE owner_sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE token_hash = ?1 AND revoked_at IS NULL").bind(hash).run(); }

export async function getOwnerPageSession(): Promise<OwnerSession | null> { try { const cookieStore = await cookies(); return getOwnerSessionFromToken(cookieStore.get(OWNER_SESSION_COOKIE)?.value); } catch { return null; } }

export function setOwnerSessionCookie(response: Response, token: string, requestUrl: string): void { const secure = process.env.NODE_ENV === "production" || requestUrl.startsWith("https://"); response.headers.append("Set-Cookie", `${OWNER_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${OWNER_SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`); }
export function clearOwnerSessionCookie(response: Response, requestUrl: string): void { const secure = process.env.NODE_ENV === "production" || requestUrl.startsWith("https://"); response.headers.append("Set-Cookie", `${OWNER_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`); }

/** Optional recognition for public pages: a D1 outage must not suppress public profile rendering. */
export async function getOptionalOwnerPageSession(): Promise<OwnerSession | null> {
  try {
    return await getOwnerPageSession();
  } catch {
    return null;
  }
}

export const prepareOwnerSession = async (cardId: string) => {
  const token = randomToken();
  const tokenHash = await hashOwnerToken(token);
  const sessionId = newDatabaseId();
  const expiresAt = new Date(Date.now() + OWNER_SESSION_TTL_SECONDS * 1000).toISOString();
  return { token, tokenHash, session: { sessionId, cardId, expiresAt } };
};
