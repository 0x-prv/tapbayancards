import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { mediaUrlForKey } from "../storage/r2.ts";

const AUTH_BATCH = 100;
const MEDIA_BATCH = 40;
const REPLACED_MEDIA_BATCH = 40;
const MEDIA_RETENTION_MS = 24 * 60 * 60_000;
const CLEANUP_LEASE_MS = 15 * 60_000;

async function deleteExpired(db: D1Database, nowIso: string) {
  const statements = [
    db.prepare("DELETE FROM google_oauth_transactions WHERE state_hash IN (SELECT state_hash FROM google_oauth_transactions WHERE expires_at <= ?1 LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM gallery_upload_batches WHERE rowid IN (SELECT rowid FROM gallery_upload_batches WHERE expires_at <= ?1 LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM google_recovery_grants WHERE token_hash IN (SELECT token_hash FROM google_recovery_grants WHERE expires_at <= ?1 LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM owner_sessions WHERE id IN (SELECT id FROM owner_sessions WHERE expires_at <= ?1 OR revoked_at IS NOT NULL LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM admin_sessions WHERE id IN (SELECT id FROM admin_sessions WHERE expires_at <= ?1 OR revoked_at IS NOT NULL LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM owner_recovery_tokens WHERE id IN (SELECT id FROM owner_recovery_tokens WHERE expires_at <= ?1 OR used_at IS NOT NULL LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM owner_recovery_attempts WHERE key_hash IN (SELECT key_hash FROM owner_recovery_attempts WHERE COALESCE(blocked_until, updated_at) < ?1 LIMIT ?2)").bind(new Date(Date.parse(nowIso) - 24 * 60 * 60_000).toISOString(), AUTH_BATCH),
    db.prepare("DELETE FROM admin_login_attempts WHERE key_hash IN (SELECT key_hash FROM admin_login_attempts WHERE COALESCE(blocked_until, updated_at) < ?1 LIMIT ?2)").bind(new Date(Date.parse(nowIso) - 24 * 60 * 60_000).toISOString(), AUTH_BATCH),
    db.prepare("DELETE FROM owner_claim_attempts WHERE key_hash IN (SELECT key_hash FROM owner_claim_attempts WHERE COALESCE(blocked_until, updated_at) < ?1 LIMIT ?2)").bind(new Date(Date.parse(nowIso) - 24 * 60 * 60_000).toISOString(), AUTH_BATCH),
    db.prepare("DELETE FROM google_recovery_rate_limits WHERE key_hash IN (SELECT key_hash FROM google_recovery_rate_limits WHERE window_started_at < ?1 LIMIT ?2)").bind(new Date(Date.parse(nowIso) - 15 * 60_000).toISOString(), AUTH_BATCH),
    db.prepare("DELETE FROM contact_exchange_rate_limits WHERE rate_key_hash IN (SELECT rate_key_hash FROM contact_exchange_rate_limits WHERE window_expires_at <= ?1 LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM profile_view_dedup WHERE rowid IN (SELECT rowid FROM profile_view_dedup WHERE expires_at <= ?1 LIMIT ?2)").bind(nowIso, AUTH_BATCH),
    db.prepare("DELETE FROM owner_upload_rate_limits WHERE card_id IN (SELECT card_id FROM owner_upload_rate_limits WHERE window_started_at < ?1 AND hour_started_at < ?2 AND reserved_count = 0 AND hour_reserved_count = 0 LIMIT ?3)").bind(new Date(Date.parse(nowIso) - 10 * 60_000).toISOString(), new Date(Date.parse(nowIso) - 60 * 60_000).toISOString(), AUTH_BATCH),
  ];
  await db.batch(statements);
}

async function hasCurrentReference(db: D1Database, cardId: string, storageKey: string): Promise<boolean> {
  const row = await db.prepare("SELECT 1 AS found FROM public_profiles p WHERE p.card_id = ?1 AND (p.profile_image_url = ?2 OR p.cover_image_url = ?2 OR p.business_logo_url = ?2 OR p.resume_storage_key = ?3 OR EXISTS (SELECT 1 FROM payment_methods pm WHERE pm.profile_id = p.id AND pm.storage_key = ?3) OR EXISTS (SELECT 1 FROM portfolio_images pi WHERE pi.profile_id = p.id AND pi.storage_key = ?3) OR EXISTS (SELECT 1 FROM portfolio_project_images ppi JOIN portfolio_projects pp ON pp.id = ppi.project_id WHERE pp.profile_id = p.id AND ppi.storage_key = ?3) OR EXISTS (SELECT 1 FROM gallery_photos gp WHERE gp.card_id = p.card_id AND gp.storage_key = ?3) OR json_extract(CASE WHEN json_valid(p.christmas_json) THEN p.christmas_json ELSE '{}' END, '$.photoUrl') = ?2 OR EXISTS (SELECT 1 FROM json_tree(CASE WHEN json_valid(p.section_content_json) THEN p.section_content_json ELSE '{}' END) AS content WHERE content.type = 'text' AND content.value IN (?2, ?3))) LIMIT 1")
    .bind(cardId, mediaUrlForKey(storageKey), storageKey).first<{ found: number }>();
  return Boolean(row);
}

export async function cleanExpiredStagedMedia(db: D1Database, bucket: R2Bucket, now = new Date()): Promise<{ claimed: number; deleted: number; retained: number; retriableFailures: number }> {
  const nowIso = now.toISOString();
  const token = crypto.randomUUID();
  const leaseUntil = new Date(now.getTime() + CLEANUP_LEASE_MS).toISOString();
  const claimed = await db.prepare("UPDATE staged_media SET cleanup_token = ?1, cleanup_lease_until = ?2 WHERE storage_key IN (SELECT sm.storage_key FROM staged_media sm WHERE sm.expires_at <= ?3 AND (sm.cleanup_lease_until IS NULL OR sm.cleanup_lease_until <= ?3) ORDER BY sm.expires_at LIMIT ?4) RETURNING storage_key, card_id, media_kind")
    .bind(token, leaseUntil, nowIso, MEDIA_BATCH).all<{ storage_key: string; card_id: string; media_kind: string }>();
  const rows = claimed.results ?? [];
  let deleted = 0; let retained = 0; let retriableFailures = 0;
  for (const row of rows) {
    try {
      // Recheck after claiming. Profile saves reject a staged row with an active cleanup lease.
      if (await hasCurrentReference(db, row.card_id, row.storage_key)) {
        await db.batch([
          db.prepare("DELETE FROM staged_media WHERE storage_key = ?1 AND cleanup_token = ?2").bind(row.storage_key, token),
          db.prepare("DELETE FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?2").bind(row.storage_key, row.card_id),
          db.prepare("DELETE FROM staged_payment_media WHERE storage_key = ?1 AND card_id = ?2").bind(row.storage_key, row.card_id),
          db.prepare("DELETE FROM gallery_upload_batch_items WHERE card_id = ?1 AND storage_key = ?2").bind(row.card_id, row.storage_key),
        ]);
        retained++;
        continue;
      }
      await bucket.delete(row.storage_key);
      await db.batch([
        db.prepare("DELETE FROM staged_media WHERE storage_key = ?1 AND card_id = ?2 AND cleanup_token = ?3").bind(row.storage_key, row.card_id, token),
        db.prepare("DELETE FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?2").bind(row.storage_key, row.card_id),
        db.prepare("DELETE FROM staged_payment_media WHERE storage_key = ?1 AND card_id = ?2").bind(row.storage_key, row.card_id),
        db.prepare("DELETE FROM gallery_upload_batch_items WHERE card_id = ?1 AND storage_key = ?2").bind(row.card_id, row.storage_key),
      ]);
      deleted++;
    } catch {
      // Keep the row and lease. It becomes claimable again after the bounded lease expires.
      retriableFailures++;
    }
  }
  return { claimed: rows.length, deleted, retained, retriableFailures };
}

async function cleanQueuedReplacedMedia(db: D1Database, bucket: R2Bucket, now: Date) {
  const nowIso = now.toISOString();
  const token = crypto.randomUUID();
  const leaseUntil = new Date(now.getTime() + CLEANUP_LEASE_MS).toISOString();
  const claimed = await db.prepare("UPDATE media_cleanup_queue SET cleanup_token = ?1, cleanup_lease_until = ?2 WHERE storage_key IN (SELECT storage_key FROM media_cleanup_queue WHERE cleanup_lease_until IS NULL OR cleanup_lease_until <= ?3 ORDER BY created_at LIMIT ?4) RETURNING storage_key, card_id")
    .bind(token, leaseUntil, nowIso, REPLACED_MEDIA_BATCH).all<{ storage_key: string; card_id: string }>();
  const rows = claimed.results ?? [];
  let deleted = 0; let retained = 0; let retriableFailures = 0;
  for (const row of rows) {
    try {
      if (await hasCurrentReference(db, row.card_id, row.storage_key)) {
        await db.prepare("DELETE FROM media_cleanup_queue WHERE storage_key = ?1 AND card_id = ?2 AND cleanup_token = ?3").bind(row.storage_key, row.card_id, token).run();
        retained++;
        continue;
      }
      await bucket.delete(row.storage_key);
      await db.prepare("DELETE FROM media_cleanup_queue WHERE storage_key = ?1 AND card_id = ?2 AND cleanup_token = ?3").bind(row.storage_key, row.card_id, token).run();
      deleted++;
    } catch {
      // The lease expires so a later schedule can repeat the idempotent R2 delete.
      retriableFailures++;
    }
  }
  return { claimed: rows.length, deleted, retained, retriableFailures };
}

export async function runScheduledCleanup(db: D1Database, bucket: R2Bucket, now = new Date()) {
  await deleteExpired(db, now.toISOString());
  const stagedMedia = await cleanExpiredStagedMedia(db, bucket, now);
  const replacedMedia = await cleanQueuedReplacedMedia(db, bucket, now);
  return { ...stagedMedia, replacedMedia };
}

export const stagedMediaCleanupPolicy = { retentionMs: MEDIA_RETENTION_MS, batchSize: MEDIA_BATCH, replacedMediaBatchSize: REPLACED_MEDIA_BATCH, leaseMs: CLEANUP_LEASE_MS } as const;
