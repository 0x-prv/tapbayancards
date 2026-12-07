import type { D1Database } from "@cloudflare/workers-types";
import type { CardStatus } from "../../types/card.ts";
import type { CardDirectoryRecord, CardRecord, ProvisionedCard } from "../../types/database.ts";
import type { ProvisioningInput } from "../validation/cards.ts";
import { buildNfcUrl, buildPublicUrl, getConfiguredAppOrigin, getNfcUrlSizeBytes, hashActivationSecret, randomActivationSecret, randomCardCode, randomCardId, randomPublicSlug } from "../nfc/provisioning.ts";
import { requireDatabase } from "./client.ts";

type CardRow = { id: string; card_code: string; public_slug: string | null; industry_id: string; status: CardStatus; label: string | null; created_at: string; updated_at: string; claimed_at: string | null; revoked_at: string | null; owner_assigned?: number; owner_name?: string | null };
type ProvisioningRow = { admin_user_id: string; request_hash: string; card_ids_json: string; quantity: number };

export class ProvisioningIdempotencyConflictError extends Error {}
export class InvalidCardStatusTransitionError extends Error {}

const mapCard = (row: CardRow): CardRecord => ({ id: row.id, cardCode: row.card_code, publicSlug: row.public_slug, industry: row.industry_id, status: row.status, label: row.label, createdAt: row.created_at, updatedAt: row.updated_at, claimedAt: row.claimed_at, revokedAt: row.revoked_at, ownerAssigned: row.owner_assigned === 1, ownerName: row.owner_name ?? null });
const mapDirectory = (row: CardRow): CardDirectoryRecord => ({ ...mapCard(row), ownerAssigned: row.owner_assigned === 1, ownerName: row.owner_name ?? null });

async function hashRequest(input: ProvisioningInput): Promise<string> {
  return hashActivationSecret(JSON.stringify({ industry: input.industry, label: input.label ?? "", quantity: input.quantity }));
}

export async function getCardById(id: string, database?: D1Database): Promise<CardRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM nfc_cards WHERE id = ?1").bind(id).first<CardRow>();
  return row ? mapCard(row) : null;
}

export async function getCardBySlug(slug: string, database?: D1Database): Promise<CardRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM nfc_cards WHERE public_slug = ?1").bind(slug).first<CardRow>();
  return row ? mapCard(row) : null;
}

export async function getCardByActivationSecret(cardId: string, secret: string, database?: D1Database): Promise<CardRecord | null> {
  const secretHash = await hashActivationSecret(secret);
  const row = await requireDatabase(database).prepare("SELECT * FROM nfc_cards WHERE id = ?1 AND activation_secret_hash = ?2").bind(cardId, secretHash).first<CardRow>();
  return row ? mapCard(row) : null;
}

async function getCardsByIds(ids: string[], database: D1Database): Promise<CardRecord[]> {
  if (!ids.length) return [];
  const placeholders = ids.map((_, index) => `?${index + 1}`).join(", ");
  const result = await database.prepare(`SELECT * FROM nfc_cards WHERE id IN (${placeholders})`).bind(...ids).all<CardRow>();
  const byId = new Map(result.results.map((row) => [row.id, mapCard(row)]));
  return ids.map((id) => byId.get(id)).filter((card): card is CardRecord => Boolean(card));
}

export async function listCards(database?: D1Database): Promise<CardRecord[]> {
  const result = await requireDatabase(database).prepare("SELECT * FROM nfc_cards ORDER BY created_at DESC").all<CardRow>();
  return result.results.map(mapCard);
}

export async function listCardDirectory(input: { query?: string; status?: "all" | CardStatus; industry?: string; page: number; pageSize: number }, database?: D1Database): Promise<{ cards: CardDirectoryRecord[]; total: number; page: number; pageSize: number }> {
  const db = requireDatabase(database);
  const clauses = ["1 = 1"];
  const params: unknown[] = [];
  if (input.query) { clauses.push("(c.id LIKE ? OR c.public_slug LIKE ? OR c.label LIKE ? OR p.name LIKE ?)"); const needle = `%${input.query}%`; params.push(needle, needle, needle, needle); }
  if (input.status && input.status !== "all") { clauses.push("c.status = ?"); params.push(input.status); }
  if (input.industry && input.industry !== "all") { clauses.push("c.industry_id = ?"); params.push(input.industry); }
  const where = clauses.join(" AND ");
  const count = await db.prepare(`SELECT COUNT(*) AS total FROM nfc_cards c LEFT JOIN public_profiles p ON p.card_id = c.id WHERE ${where}`).bind(...params).first<{ total: number }>();
  const offset = (input.page - 1) * input.pageSize;
  const rows = await db.prepare(`SELECT c.*, CASE WHEN oc.claimed_at IS NOT NULL THEN 1 ELSE 0 END AS owner_assigned, p.name AS owner_name FROM nfc_cards c LEFT JOIN public_profiles p ON p.card_id = c.id LEFT JOIN owner_credentials oc ON oc.card_id = c.id WHERE ${where} ORDER BY c.created_at DESC LIMIT ? OFFSET ?`).bind(...params, input.pageSize, offset).all<CardRow>();
  return { cards: rows.results.map(mapDirectory), total: count?.total ?? 0, page: input.page, pageSize: input.pageSize };
}

export async function getCardDirectoryById(id: string, database?: D1Database): Promise<CardDirectoryRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT c.*, CASE WHEN oc.claimed_at IS NOT NULL THEN 1 ELSE 0 END AS owner_assigned, p.name AS owner_name FROM nfc_cards c LEFT JOIN public_profiles p ON p.card_id = c.id LEFT JOIN owner_credentials oc ON oc.card_id = c.id WHERE c.id = ?1").bind(id).first<CardRow>();
  return row ? mapDirectory(row) : null;
}

export async function getCardStats(database?: D1Database): Promise<{ total: number; active: number; unclaimed: number; revoked: number }> {
  const row = await requireDatabase(database).prepare("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS active, COALESCE(SUM(CASE WHEN status = 'unclaimed' THEN 1 ELSE 0 END), 0) AS unclaimed, COALESCE(SUM(CASE WHEN status = 'revoked' THEN 1 ELSE 0 END), 0) AS revoked FROM nfc_cards").first<{ total: number; active: number; unclaimed: number; revoked: number }>();
  return row ?? { total: 0, active: 0, unclaimed: 0, revoked: 0 };
}

export async function provisionCards(adminUserId: string, input: ProvisioningInput, idempotencyKey: string, database?: D1Database): Promise<{ cards: CardRecord[]; provisioned: ProvisionedCard[]; replayed: boolean }> {
  const db = requireDatabase(database);
  const requestHash = await hashRequest(input);
  const existing = await db.prepare("SELECT admin_user_id, request_hash, card_ids_json, quantity FROM provisioning_requests WHERE idempotency_key = ?1").bind(idempotencyKey).first<ProvisioningRow>();
  if (existing) {
    if (existing.admin_user_id !== adminUserId || existing.request_hash !== requestHash) throw new ProvisioningIdempotencyConflictError("This idempotency key was already used for a different request.");
    return { cards: await getCardsByIds(JSON.parse(existing.card_ids_json) as string[], db), provisioned: [], replayed: true };
  }

  const origin = getConfiguredAppOrigin();
  const generated = await Promise.all(Array.from({ length: input.quantity }, async () => {
    const id = randomCardId(); const secret = randomActivationSecret(); const slug = randomPublicSlug();
    const nfcUrl = buildNfcUrl(origin, id, secret);
    return { id, secret, secretHash: await hashActivationSecret(secret), cardCode: randomCardCode(), slug, nfcUrl, publicUrl: buildPublicUrl(origin, slug) };
  }));
  const cardIds = generated.map((item) => item.id);
  const statements = [db.prepare("INSERT INTO provisioning_requests (idempotency_key, admin_user_id, request_hash, card_ids_json, quantity) VALUES (?1, ?2, ?3, ?4, ?5)").bind(idempotencyKey, adminUserId, requestHash, JSON.stringify(cardIds), input.quantity), ...generated.map((item) => db.prepare("INSERT INTO nfc_cards (id, card_code, public_slug, industry_id, status, label, activation_secret_hash, activation_secret_created_at, provisioning_request_key) VALUES (?1, ?2, ?3, ?4, 'unclaimed', ?5, ?6, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?7)").bind(item.id, item.cardCode, item.slug, input.industry, input.label || null, item.secretHash, idempotencyKey)), db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, 'admin', ?2, 'cards_provisioned', 'provisioning_request', ?3, ?4)").bind(crypto.randomUUID(), adminUserId, idempotencyKey, JSON.stringify({ quantity: input.quantity, cardIds }))];
  await db.batch(statements);
  const cards = await getCardsByIds(cardIds, db);
  const byId = new Map(generated.map((item) => [item.id, item]));
  return { cards, replayed: false, provisioned: cards.map((card) => { const item = byId.get(card.id)!; return { card, publicUrl: item.publicUrl, nfcUrl: item.nfcUrl, nfcUrlBytes: getNfcUrlSizeBytes(item.nfcUrl) }; }) };
}

export async function transitionCardStatus(id: string, nextStatus: CardStatus, adminUserId: string, database?: D1Database): Promise<CardRecord> {
  const db = requireDatabase(database);
  const current = await getCardById(id, db);
  if (!current) throw new Error("Card not found.");
  if (current.status === nextStatus) return current;
  if (current.status === "revoked" || nextStatus === "unclaimed") throw new InvalidCardStatusTransitionError("That card status transition is not allowed.");
  if (nextStatus === "active") {
    const owner = await db.prepare("SELECT claimed_at FROM owner_credentials WHERE card_id = ?1").bind(id).first<{ claimed_at: string | null }>();
    if (!owner?.claimed_at) throw new InvalidCardStatusTransitionError("A card cannot become active before owner claiming is complete.");
  }
  await db.batch([
    db.prepare("UPDATE nfc_cards SET status = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), revoked_at = CASE WHEN ?1 = 'revoked' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE revoked_at END WHERE id = ?2").bind(nextStatus, id),
    db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, 'admin', ?2, 'card_status_changed', 'nfc_card', ?3, ?4)").bind(crypto.randomUUID(), adminUserId, id, JSON.stringify({ from: current.status, to: nextStatus })),
  ]);
  const updated = await getCardById(id, db);
  if (!updated) throw new Error("Card status changed but could not be read back.");
  return updated;
}
