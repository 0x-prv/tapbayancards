import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase } from "./client.ts";
import type { ContactSubmissionInput } from "@/lib/validation/contact-exchange";

const PUBLIC_SUBMISSION_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_LEADS_PER_CARD = 1_000;
const MAX_RATE_LIMIT_KEYS = 50_000;
const PAGE_SIZE = 20;
export class InvalidLeadCursorError extends Error {
  constructor() { super("Invalid lead cursor."); this.name = "InvalidLeadCursorError"; }
}

export type ContactLeadSummary = { id: string; fullName: string; email: string | null; phone: string | null; company: string | null; messagePreview: string; createdAt: string; readAt: string | null };
export type ContactLeadDetails = ContactLeadSummary & { message: string; consentedAt: string };
type LeadRow = { id: string; full_name: string; email: string | null; phone: string | null; company: string | null; message: string | null; created_at: string; read_at: string | null; consented_at?: string };
const mapLeadSummary = (row: LeadRow): ContactLeadSummary => ({ id: row.id, fullName: row.full_name, email: row.email, phone: row.phone, company: row.company, messagePreview: (row.message ?? "").slice(0, 180), createdAt: row.created_at, readAt: row.read_at });

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function hmac(value: string): Promise<string | null> {
  const secret = process.env.CONTACT_EXCHANGE_RATE_SECRET?.trim();
  if (!secret || secret.length < 32) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

export async function getEnabledContactExchangeCardId(slug: string, database?: D1Database): Promise<string | null> {
  const row = await requireDatabase(database).prepare("SELECT p.card_id FROM public_profiles p JOIN nfc_cards c ON c.id = p.card_id WHERE p.slug = ?1 AND p.contact_exchange_enabled = 1 AND c.status = 'active'").bind(slug).first<{ card_id: string }>();
  return row?.card_id ?? null;
}

export async function setContactExchangeEnabled(input: { cardId: string; ownerSessionId: string; enabled: boolean }, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database).prepare("UPDATE public_profiles SET contact_exchange_enabled = ?1 WHERE card_id = ?2 AND EXISTS (SELECT 1 FROM owner_sessions s JOIN owner_credentials oc ON oc.card_id = s.card_id JOIN nfc_cards c ON c.id = s.card_id WHERE s.id = ?3 AND s.card_id = ?2 AND s.revoked_at IS NULL AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND oc.claimed_at IS NOT NULL AND c.status = 'active')").bind(input.enabled ? 1 : 0, input.cardId, input.ownerSessionId).run();
  return result.meta.changes === 1;
}

export async function countUnreadContactLeads(cardId: string, database?: D1Database): Promise<number> {
  const row = await requireDatabase(database).prepare("SELECT COUNT(*) AS total FROM contact_exchange_leads WHERE card_id = ?1 AND read_at IS NULL").bind(cardId).first<{ total: number }>();
  return row?.total ?? 0;
}

export async function listContactLeads(input: { cardId: string; search?: string; cursor?: string; limit?: number }, database?: D1Database): Promise<{ leads: ContactLeadSummary[]; nextCursor: string | null; unreadCount: number }> {
  const db = requireDatabase(database);
  const limit = Math.min(Math.max(input.limit ?? PAGE_SIZE, 1), PAGE_SIZE);
  const search = input.search?.trim().slice(0, 80) ?? "";
  let cursor: { createdAt: string; id: string } | null = null;
  if (input.cursor) {
    const separator = input.cursor.lastIndexOf("|");
    const createdAt = input.cursor.slice(0, separator);
    const id = input.cursor.slice(separator + 1);
    if (separator < 1 || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(createdAt) || !/^[\w-]{1,80}$/.test(id)) throw new InvalidLeadCursorError();
    cursor = { createdAt, id };
  }
  const clauses = ["card_id = ?1"];
  const values: unknown[] = [input.cardId];
  if (search) {
    values.push(search);
    const searchParam = `?${values.length}`;
    clauses.push(`(instr(lower(full_name), lower(${searchParam})) > 0 OR instr(lower(COALESCE(email, '')), lower(${searchParam})) > 0 OR instr(lower(COALESCE(phone, '')), lower(${searchParam})) > 0 OR instr(lower(COALESCE(company, '')), lower(${searchParam})) > 0 OR instr(lower(COALESCE(message, '')), lower(${searchParam})) > 0)`);
  }
  if (cursor) {
    values.push(cursor.createdAt, cursor.id);
    const createdAtParam = `?${values.length - 1}`;
    const idParam = `?${values.length}`;
    clauses.push(`(created_at < ${createdAtParam} OR (created_at = ${createdAtParam} AND id < ${idParam}))`);
  }
  values.push(limit + 1);
  const result = await db.prepare(`SELECT id, full_name, email, phone, company, substr(message, 1, 180) AS message, created_at, read_at FROM contact_exchange_leads WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ?${values.length}`).bind(...values).all<LeadRow>();
  const hasMore = result.results.length > limit;
  const page = result.results.slice(0, limit);
  const last = page.at(-1);
  const [unreadCount] = await Promise.all([countUnreadContactLeads(input.cardId, db)]);
  return { leads: page.map(mapLeadSummary), nextCursor: hasMore && last ? `${last.created_at}|${last.id}` : null, unreadCount };
}

export async function getContactLead(input: { cardId: string; leadId: string }, database?: D1Database): Promise<ContactLeadDetails | null> {
  const row = await requireDatabase(database).prepare("SELECT id, full_name, email, phone, company, message, created_at, read_at, consented_at FROM contact_exchange_leads WHERE card_id = ?1 AND id = ?2").bind(input.cardId, input.leadId).first<LeadRow>();
  return row ? { ...mapLeadSummary(row), message: row.message ?? "", consentedAt: row.consented_at ?? "" } : null;
}

export async function setContactLeadRead(input: { cardId: string; leadId: string; read: boolean }, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database).prepare("UPDATE contact_exchange_leads SET read_at = CASE WHEN ?1 = 1 THEN COALESCE(read_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ELSE NULL END WHERE card_id = ?2 AND id = ?3").bind(input.read ? 1 : 0, input.cardId, input.leadId).run();
  return result.meta.changes === 1;
}

export async function deleteContactLead(input: { cardId: string; leadId: string }, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database).prepare("DELETE FROM contact_exchange_leads WHERE card_id = ?1 AND id = ?2").bind(input.cardId, input.leadId).run();
  return result.meta.changes === 1;
}

export async function submitContactLead(input: ContactSubmissionInput & { cardId: string; networkAddress?: string | null; now?: Date }, database?: D1Database): Promise<"created" | "duplicate" | "rate-limited" | "disabled" | "capacity"> {
  const db = requireDatabase(database);
  const now = input.now ?? new Date();
  const bucketStart = Math.floor(now.getTime() / RATE_WINDOW_MS) * RATE_WINDOW_MS;
  const bucket = new Date(bucketStart).toISOString();
  const expiresAt = new Date(bucketStart + RATE_WINDOW_MS).toISOString();
  const networkAddress = input.networkAddress?.trim() || "unavailable";
  if (networkAddress.length > 128) throw new Error("Invalid network address.");
  const [rateKeyHash, submissionKeyHash] = await Promise.all([hmac(`${bucket}|${networkAddress}`), hmac(`submission|${input.cardId}|${input.submissionKey}`)]);
  if (!rateKeyHash || !submissionKeyHash) throw new Error("Contact exchange rate protection is not configured.");

  const results = await db.batch([
    db.prepare("DELETE FROM contact_exchange_rate_limits WHERE rate_key_hash IN (SELECT rate_key_hash FROM contact_exchange_rate_limits WHERE window_expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now') LIMIT 100)"),
    db.prepare("INSERT INTO contact_exchange_rate_limits (rate_key_hash, window_expires_at, submission_count) SELECT ?1, ?2, 1 WHERE EXISTS (SELECT 1 FROM public_profiles p JOIN nfc_cards c ON c.id = p.card_id WHERE p.card_id = ?3 AND p.contact_exchange_enabled = 1 AND c.status = 'active') AND (EXISTS (SELECT 1 FROM contact_exchange_rate_limits WHERE rate_key_hash = ?1) OR (SELECT COUNT(*) FROM contact_exchange_rate_limits) < ?6) AND (SELECT COUNT(*) FROM contact_exchange_leads WHERE card_id = ?3) < ?7 AND NOT EXISTS (SELECT 1 FROM contact_exchange_leads WHERE card_id = ?3 AND submission_key_hash = ?4) ON CONFLICT(rate_key_hash) DO UPDATE SET submission_count = contact_exchange_rate_limits.submission_count + 1 WHERE contact_exchange_rate_limits.submission_count < ?5").bind(rateKeyHash, expiresAt, input.cardId, submissionKeyHash, PUBLIC_SUBMISSION_LIMIT, MAX_RATE_LIMIT_KEYS, MAX_LEADS_PER_CARD),
    db.prepare("INSERT INTO contact_exchange_leads (id, card_id, full_name, email, phone, company, message, consented_at, submission_key_hash) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?8 WHERE changes() = 1 AND EXISTS (SELECT 1 FROM public_profiles p JOIN nfc_cards c ON c.id = p.card_id WHERE p.card_id = ?2 AND p.contact_exchange_enabled = 1 AND c.status = 'active') ON CONFLICT(card_id, submission_key_hash) DO NOTHING").bind(crypto.randomUUID(), input.cardId, input.fullName, input.email || null, input.phone || null, input.company || null, input.message || null, submissionKeyHash),
  ]);
  if (results[2]?.meta.changes === 1) return "created";

  const [existing, target, capacity] = await Promise.all([
    db.prepare("SELECT id FROM contact_exchange_leads WHERE card_id = ?1 AND submission_key_hash = ?2").bind(input.cardId, submissionKeyHash).first<{ id: string }>(),
    db.prepare("SELECT 1 AS enabled FROM public_profiles p JOIN nfc_cards c ON c.id = p.card_id WHERE p.card_id = ?1 AND p.contact_exchange_enabled = 1 AND c.status = 'active'").bind(input.cardId).first<{ enabled: number }>(),
    db.prepare("SELECT COUNT(*) AS total FROM contact_exchange_leads WHERE card_id = ?1").bind(input.cardId).first<{ total: number }>(),
  ]);
  if (existing) return "duplicate";
  if (!target) return "disabled";
  if ((capacity?.total ?? 0) >= MAX_LEADS_PER_CARD) return "capacity";
  return "rate-limited";
}
