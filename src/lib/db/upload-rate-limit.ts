import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase } from "./client.ts";

export const OWNER_UPLOAD_WINDOW_MS = 10 * 60_000;
export const OWNER_UPLOAD_LIMIT = 30;
export const OWNER_UPLOAD_HOURLY_LIMIT = 100;
export type UploadReservation = { cardId: string; windowStartedAt: string; hourStartedAt: string };

export async function reserveOwnerUpload(cardId: string, now = new Date(), database?: D1Database): Promise<{ reservation: UploadReservation | null; retryAfterSeconds: number }> {
  const db = requireDatabase(database);
  const start = Math.floor(now.getTime() / OWNER_UPLOAD_WINDOW_MS) * OWNER_UPLOAD_WINDOW_MS;
  const windowStartedAt = new Date(start).toISOString();
  const hourStart = Math.floor(now.getTime() / 3_600_000) * 3_600_000;
  const hourStartedAt = new Date(hourStart).toISOString();
  const row = await db.prepare("INSERT INTO owner_upload_rate_limits (card_id, window_started_at, request_count, stored_count, reserved_count, hour_started_at, hour_request_count, hour_stored_count, hour_reserved_count) VALUES (?1, ?2, 1, 0, 1, ?3, 1, 0, 1) ON CONFLICT(card_id) DO UPDATE SET window_started_at = excluded.window_started_at, request_count = CASE WHEN owner_upload_rate_limits.window_started_at = excluded.window_started_at THEN owner_upload_rate_limits.request_count + 1 ELSE 1 END, stored_count = CASE WHEN owner_upload_rate_limits.window_started_at = excluded.window_started_at THEN owner_upload_rate_limits.stored_count ELSE 0 END, reserved_count = CASE WHEN owner_upload_rate_limits.window_started_at = excluded.window_started_at THEN owner_upload_rate_limits.reserved_count + 1 ELSE 1 END, hour_started_at = excluded.hour_started_at, hour_request_count = CASE WHEN owner_upload_rate_limits.hour_started_at = excluded.hour_started_at THEN owner_upload_rate_limits.hour_request_count + 1 ELSE 1 END, hour_stored_count = CASE WHEN owner_upload_rate_limits.hour_started_at = excluded.hour_started_at THEN owner_upload_rate_limits.hour_stored_count ELSE 0 END, hour_reserved_count = CASE WHEN owner_upload_rate_limits.hour_started_at = excluded.hour_started_at THEN owner_upload_rate_limits.hour_reserved_count + 1 ELSE 1 END WHERE (CASE WHEN owner_upload_rate_limits.window_started_at = excluded.window_started_at THEN owner_upload_rate_limits.request_count ELSE 0 END) < ?4 AND (CASE WHEN owner_upload_rate_limits.hour_started_at = excluded.hour_started_at THEN owner_upload_rate_limits.hour_request_count ELSE 0 END) < ?5 RETURNING card_id")
    .bind(cardId, windowStartedAt, hourStartedAt, OWNER_UPLOAD_LIMIT, OWNER_UPLOAD_HOURLY_LIMIT).first<{ card_id: string }>();
  let retryAt = start + OWNER_UPLOAD_WINDOW_MS;
  if (!row) {
    const current = await db.prepare("SELECT hour_started_at, hour_request_count FROM owner_upload_rate_limits WHERE card_id = ?1").bind(cardId).first<{ hour_started_at: string; hour_request_count: number }>();
    if (current?.hour_started_at === hourStartedAt && current.hour_request_count >= OWNER_UPLOAD_HOURLY_LIMIT) retryAt = hourStart + 3_600_000;
  }
  const retryAfterSeconds = Math.max(1, Math.ceil((retryAt - now.getTime()) / 1000));
  return { reservation: row ? { cardId, windowStartedAt, hourStartedAt } : null, retryAfterSeconds };
}

export async function finishOwnerUploadReservation(reservation: UploadReservation, stored: boolean, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("UPDATE owner_upload_rate_limits SET reserved_count = CASE WHEN window_started_at = ?2 AND reserved_count > 0 THEN reserved_count - 1 ELSE reserved_count END, stored_count = CASE WHEN window_started_at = ?2 THEN stored_count + ?1 ELSE stored_count END, hour_reserved_count = CASE WHEN hour_reserved_count > 0 THEN hour_reserved_count - 1 ELSE 0 END, hour_stored_count = hour_stored_count + ?1 WHERE card_id = ?3 AND hour_started_at = ?4 AND hour_reserved_count > 0")
    .bind(stored ? 1 : 0, reservation.windowStartedAt, reservation.cardId, reservation.hourStartedAt).run();
}
