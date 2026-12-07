import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase } from "../db/client.ts";
import { hashToken } from "./token-hash.ts";
import type { OwnerSession } from "./owner-session-token.ts";

export const hashOwnerToken = hashToken;

export async function getOwnerSessionFromToken(token: string | undefined, database?: D1Database): Promise<OwnerSession | null> {
  if (!token) return null;
  const db = requireDatabase(database);
  const tokenHash = await hashOwnerToken(token);
  const row = await db.prepare("SELECT s.id AS session_id, s.card_id, s.expires_at FROM owner_sessions s JOIN nfc_cards c ON c.id = s.card_id JOIN owner_credentials oc ON oc.card_id = s.card_id WHERE s.token_hash = ?1 AND s.revoked_at IS NULL AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND c.status = 'active' AND oc.claimed_at IS NOT NULL").bind(tokenHash).first<{ session_id: string; card_id: string; expires_at: string }>();
  return row ? { sessionId: row.session_id, cardId: row.card_id, expiresAt: row.expires_at } : null;
}

export async function revokeOwnerSession(token: string | undefined, database?: D1Database): Promise<void> {
  if (!token) return;
  const hash = await hashOwnerToken(token);
  await requireDatabase(database).prepare("UPDATE owner_sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE token_hash = ?1 AND revoked_at IS NULL").bind(hash).run();
}
