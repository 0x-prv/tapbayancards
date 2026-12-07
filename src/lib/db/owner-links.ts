import type { D1Database } from "@cloudflare/workers-types";
import { hashToken } from "../auth/token-hash.ts";
import { prepareOwnerSession, type OwnerSession } from "../auth/owner-session-token.ts";
import { newDatabaseId, requireDatabase } from "./client.ts";

function randomOwnerLinkToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function createOwnerLink(cardId: string, adminUserId: string, database?: D1Database): Promise<string> {
  const db = requireDatabase(database);
  const card = await db.prepare("SELECT c.id FROM nfc_cards c JOIN owner_credentials oc ON oc.card_id = c.id WHERE c.id = ?1 AND c.status = 'active' AND c.public_slug IS NOT NULL AND oc.claimed_at IS NOT NULL").bind(cardId).first<{ id: string }>();
  if (!card) throw new Error("Only an active, claimed card can have an owner link.");
  const token = randomOwnerLinkToken();
  const tokenHash = await hashToken(token);
  await db.batch([
    db.prepare("UPDATE owner_links SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?1 AND revoked_at IS NULL").bind(cardId),
    db.prepare("INSERT INTO owner_links (id, card_id, token_hash, created_by_admin_id) VALUES (?1, ?2, ?3, ?4)").bind(newDatabaseId(), cardId, tokenHash, adminUserId),
  ]);
  return token;
}

export async function revokeOwnerLink(cardId: string, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database).prepare("UPDATE owner_links SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?1 AND revoked_at IS NULL").bind(cardId).run();
  return result.meta.changes > 0;
}

type OwnerLinkRow = { id: string; card_id: string; public_slug: string };

export async function exchangeOwnerLink(token: string, database?: D1Database): Promise<{ cardId: string; publicSlug: string; ownerToken: string; session: OwnerSession } | null> {
  const db = requireDatabase(database);
  const tokenHash = await hashToken(token);
  const row = await db.prepare("SELECT l.id, l.card_id, c.public_slug FROM owner_links l JOIN nfc_cards c ON c.id = l.card_id JOIN owner_credentials oc ON oc.card_id = l.card_id WHERE l.token_hash = ?1 AND l.revoked_at IS NULL AND c.status = 'active' AND c.public_slug IS NOT NULL AND oc.claimed_at IS NOT NULL").bind(tokenHash).first<OwnerLinkRow>();
  if (!row) return null;
  const prepared = await prepareOwnerSession(row.card_id);
  const results = await db.batch([
    db.prepare("INSERT INTO owner_sessions (id, card_id, token_hash, expires_at) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM owner_links l JOIN nfc_cards c ON c.id = l.card_id JOIN owner_credentials oc ON oc.card_id = l.card_id WHERE l.id = ?5 AND l.token_hash = ?6 AND l.revoked_at IS NULL AND c.status = 'active' AND c.public_slug = ?7 AND oc.claimed_at IS NOT NULL)").bind(prepared.session.sessionId, row.card_id, prepared.tokenHash, prepared.session.expiresAt, row.id, tokenHash, row.public_slug),
  ]);
  if (results[0]?.meta.changes !== 1) return null;
  return { cardId: row.card_id, publicSlug: row.public_slug, ownerToken: prepared.token, session: prepared.session };
}
