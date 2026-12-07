import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase, newDatabaseId } from "./client.ts";
import { hashToken } from "../auth/token-hash.ts";
import { prepareOwnerSession, type OwnerSession } from "../auth/owner-session-token.ts";

export const OWNER_RECOVERY_TTL_SECONDS = 15 * 60;

type RecoveryRow = { id: string; card_id: string; public_slug: string; expires_at: string; used_at: string | null };

function randomRecoveryToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function createOwnerRecoveryToken(cardId: string, adminUserId: string, database?: D1Database): Promise<{ token: string; expiresAt: string }> {
  const db = requireDatabase(database);
  const card = await db.prepare("SELECT c.id FROM nfc_cards c JOIN owner_credentials oc ON oc.card_id = c.id WHERE c.id = ?1 AND c.status = 'active' AND oc.claimed_at IS NOT NULL").bind(cardId).first<{ id: string }>();
  if (!card) throw new Error("Only an active, claimed card can be recovered.");
  const token = randomRecoveryToken();
  const expiresAt = new Date(Date.now() + OWNER_RECOVERY_TTL_SECONDS * 1000).toISOString();
  const tokenHash = await hashToken(token);
  await db.batch([
    db.prepare("UPDATE owner_recovery_tokens SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?1 AND used_at IS NULL").bind(cardId),
    db.prepare("INSERT INTO owner_recovery_tokens (id, card_id, token_hash, expires_at, created_by_admin_id) VALUES (?1, ?2, ?3, ?4, ?5)").bind(newDatabaseId(), cardId, tokenHash, expiresAt, adminUserId),
  ]);
  return { token, expiresAt };
}

export async function claimOwnerRecoveryToken(token: string, database?: D1Database): Promise<{ cardId: string; tokenId: string; publicSlug: string; ownerToken: string; session: OwnerSession } | null> {
  const db = requireDatabase(database);
  const tokenHash = await hashToken(token);
  const row = await db.prepare("SELECT r.id, r.card_id, c.public_slug, r.expires_at, r.used_at FROM owner_recovery_tokens r JOIN nfc_cards c ON c.id = r.card_id JOIN owner_credentials oc ON oc.card_id = r.card_id WHERE r.token_hash = ?1 AND r.used_at IS NULL AND r.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND c.status = 'active' AND c.public_slug IS NOT NULL AND oc.claimed_at IS NOT NULL").bind(tokenHash).first<RecoveryRow>();
  if (!row) return null;
  const preparedSession = await prepareOwnerSession(row.card_id);
  const results = await db.batch([
    db.prepare("UPDATE owner_recovery_tokens SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?1 AND token_hash = ?2 AND used_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND EXISTS (SELECT 1 FROM nfc_cards c JOIN owner_credentials oc ON oc.card_id = c.id WHERE c.id = ?3 AND c.status = 'active' AND c.public_slug = ?4 AND oc.claimed_at IS NOT NULL)").bind(row.id, tokenHash, row.card_id, row.public_slug),
    db.prepare("INSERT INTO owner_sessions (id, card_id, token_hash, expires_at) SELECT ?1, ?2, ?3, ?4 WHERE changes() = 1").bind(preparedSession.session.sessionId, row.card_id, preparedSession.tokenHash, preparedSession.session.expiresAt),
  ]);
  if (results[0]?.meta.changes !== 1 || results[1]?.meta.changes !== 1) return null;
  return { cardId: row.card_id, tokenId: row.id, publicSlug: row.public_slug, ownerToken: preparedSession.token, session: preparedSession.session };
}
