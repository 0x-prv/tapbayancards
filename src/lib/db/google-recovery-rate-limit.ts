import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase } from "./client.ts";

const WINDOW_MS = 15 * 60_000;
const MAX_REQUESTS = 5;
const MAX_KEYS = 20_000;

export async function allowGoogleRecoveryStart(keyHash: string, now = new Date(), database?: D1Database): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const db = requireDatabase(database);
  const start = Math.floor(now.getTime() / WINDOW_MS) * WINDOW_MS;
  const windowStartedAt = new Date(start).toISOString();
  const row = await db.prepare("INSERT INTO google_recovery_rate_limits (key_hash, window_started_at, request_count) SELECT ?1, ?2, 1 WHERE EXISTS (SELECT 1 FROM google_recovery_rate_limits WHERE key_hash = ?1) OR (SELECT COUNT(*) FROM google_recovery_rate_limits) < ?4 ON CONFLICT(key_hash) DO UPDATE SET window_started_at = excluded.window_started_at, request_count = CASE WHEN google_recovery_rate_limits.window_started_at = excluded.window_started_at THEN google_recovery_rate_limits.request_count + 1 ELSE 1 END WHERE google_recovery_rate_limits.window_started_at <> excluded.window_started_at OR google_recovery_rate_limits.request_count < ?3 RETURNING key_hash")
    .bind(keyHash, windowStartedAt, MAX_REQUESTS, MAX_KEYS).first<{ key_hash: string }>();
  const retryAfterSeconds = Math.max(1, Math.ceil((start + WINDOW_MS - now.getTime()) / 1000));
  return { allowed: Boolean(row), retryAfterSeconds };
}
