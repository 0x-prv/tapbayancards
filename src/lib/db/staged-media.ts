import type { D1Database } from "@cloudflare/workers-types";
import type { MediaKind } from "@/lib/storage/r2";
import { requireDatabase } from "./client.ts";

/**
 * Kinds the staged_media table accepts (its CHECK constraint). A Christmas
 * photo is stored under its own "christmas" key path but staged as a
 * "profile" image, so no table rebuild is needed.
 */
export type StagedMediaKind = Exclude<MediaKind, "christmas">;

export const MAX_STAGED_MEDIA_COUNT = 30;
export const MAX_STAGED_MEDIA_BYTES = 100 * 1024 * 1024;
export class StagedMediaCapacityError extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) { super("This card has reached its pending upload storage limit."); this.name = "StagedMediaCapacityError"; this.retryAfterSeconds = retryAfterSeconds; }
}

export async function registerStagedMedia(cardId: string, storageKey: string, kind: StagedMediaKind, byteSize = 0, database?: D1Database): Promise<void> {
  const db = requireDatabase(database);
  const result = await db.prepare("INSERT INTO staged_media (storage_key, card_id, media_kind, byte_size) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM staged_media WHERE card_id = ?2) < ?5 AND (SELECT COALESCE(SUM(byte_size), 0) FROM staged_media WHERE card_id = ?2) + ?4 <= ?6 AND (?3 != 'gallery' OR (SELECT COUNT(*) FROM gallery_photos WHERE card_id = ?2) + (SELECT COUNT(*) FROM staged_media WHERE card_id = ?2 AND media_kind = 'gallery') < 100)")
    .bind(storageKey, cardId, kind, byteSize, MAX_STAGED_MEDIA_COUNT, MAX_STAGED_MEDIA_BYTES).run();
  if (result.meta.changes !== 1) {
    const earliest = await db.prepare("SELECT MIN(expires_at) AS expires_at FROM staged_media WHERE card_id = ?1").bind(cardId).first<{ expires_at: string | null }>();
    const retryAfterSeconds = earliest?.expires_at ? Math.max(1, Math.ceil((Date.parse(earliest.expires_at) - Date.now()) / 1000)) : 86_400;
    throw new StagedMediaCapacityError(retryAfterSeconds);
  }
}

export async function removeStagedMedia(cardId: string, storageKey: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("DELETE FROM staged_media WHERE card_id = ?1 AND storage_key = ?2").bind(cardId, storageKey).run();
}

export async function hasActiveStagedMedia(cardId: string, storageKey: string, kind: StagedMediaKind, database?: D1Database): Promise<boolean> {
  return Boolean(await requireDatabase(database).prepare("SELECT 1 AS found FROM staged_media WHERE card_id = ?1 AND storage_key = ?2 AND media_kind = ?3 AND cleanup_token IS NULL").bind(cardId, storageKey, kind).first());
}
