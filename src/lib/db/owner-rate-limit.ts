import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase } from "./client.ts";

export const OWNER_CLAIM_MAX_FAILURES = 5;
export const OWNER_CLAIM_BLOCK_MINUTES = 15;

export async function isOwnerClaimBlocked(keyHash: string, database?: D1Database): Promise<boolean> { const row = await requireDatabase(database).prepare("SELECT blocked_until FROM owner_claim_attempts WHERE key_hash = ?1 AND blocked_until > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(keyHash).first<{ blocked_until: string | null }>(); return Boolean(row?.blocked_until); }
export async function recordOwnerClaimFailure(keyHash: string, database?: D1Database): Promise<void> { await requireDatabase(database).prepare("INSERT INTO owner_claim_attempts (key_hash, failures) VALUES (?1, 1) ON CONFLICT(key_hash) DO UPDATE SET failures = CASE WHEN first_attempt_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes') THEN 1 ELSE failures + 1 END, first_attempt_at = CASE WHEN first_attempt_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes') THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE first_attempt_at END, blocked_until = CASE WHEN first_attempt_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes') AND failures + 1 >= ?2 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+15 minutes') ELSE blocked_until END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(keyHash, OWNER_CLAIM_MAX_FAILURES).run(); }
export async function clearOwnerClaimFailures(keyHash: string, database?: D1Database): Promise<void> { await requireDatabase(database).prepare("DELETE FROM owner_claim_attempts WHERE key_hash = ?1").bind(keyHash).run(); }
