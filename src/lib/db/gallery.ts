import type { D1Database } from "@cloudflare/workers-types";
import type { GalleryAlbum, GalleryAlbumSummary, GalleryPreviewPhoto } from "@/types/gallery";
import { mediaUrlForKey } from "@/lib/storage/r2";
import { requireDatabase } from "./client.ts";

type AlbumRow = { id: string; title: string; description: string; sort_order: number; cover_photo_id: string | null; photo_id: string | null; storage_key: string | null; caption: string | null; photo_sort_order: number | null; width: number | null; height: number | null };

export async function listOwnerGallery(cardId: string, database?: D1Database): Promise<GalleryAlbum[]> {
  const db = requireDatabase(database);
  const result = await db.prepare("SELECT a.id,a.title,a.description,a.sort_order,a.cover_photo_id,p.id AS photo_id,p.storage_key,p.caption,p.sort_order AS photo_sort_order,p.width,p.height FROM gallery_albums a LEFT JOIN gallery_photos p ON p.album_id=a.id AND p.card_id=a.card_id WHERE a.card_id=?1 ORDER BY a.sort_order,a.created_at,p.sort_order,p.created_at").bind(cardId).all<AlbumRow>();
  const albums = new Map<string, GalleryAlbum>();
  for (const row of result.results ?? []) {
    let album = albums.get(row.id);
    if (!album) {
      album = { id: row.id, title: row.title, description: row.description, sortOrder: row.sort_order, coverPhotoId: row.cover_photo_id, photos: [] };
      albums.set(row.id, album);
    }
    if (row.photo_id && row.storage_key) album.photos.push({ id: row.photo_id, storageKey: row.storage_key, imageUrl: mediaUrlForKey(row.storage_key), caption: row.caption ?? "", sortOrder: row.photo_sort_order ?? 0, width: row.width ?? 1, height: row.height ?? 1 });
  }
  return [...albums.values()];
}

export async function getGalleryCapacity(cardId: string, database?: D1Database): Promise<{ photoCount: number; stagedCount: number; stagedBytes: number }> {
  const row = await requireDatabase(database).prepare("SELECT (SELECT COUNT(*) FROM gallery_photos WHERE card_id=?1) AS photo_count,(SELECT COUNT(*) FROM staged_media WHERE card_id=?1 AND media_kind='gallery') AS staged_count,(SELECT COALESCE(SUM(byte_size),0) FROM staged_media WHERE card_id=?1) AS staged_bytes").bind(cardId).first<{ photo_count: number; staged_count: number; staged_bytes: number }>();
  return { photoCount: row?.photo_count ?? 0, stagedCount: row?.staged_count ?? 0, stagedBytes: row?.staged_bytes ?? 0 };
}

export async function reserveGalleryBatchItem(cardId: string, batchId: string, photoCount: number, itemIndex: number, database?: D1Database): Promise<{ reserved: boolean; existingStorageKey?: string }> {
  const db = requireDatabase(database);
  await db.prepare("INSERT INTO gallery_upload_batches (card_id,batch_id,photo_count) VALUES (?1,?2,?3) ON CONFLICT(card_id,batch_id) DO NOTHING").bind(cardId, batchId, photoCount).run();
  const batch = await db.prepare("SELECT photo_count FROM gallery_upload_batches WHERE card_id=?1 AND batch_id=?2 AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(cardId, batchId).first<{ photo_count: number }>();
  if (!batch || batch.photo_count !== photoCount || itemIndex < 0 || itemIndex >= photoCount) return { reserved: false };
  const existing = await db.prepare("SELECT storage_key FROM gallery_upload_batch_items WHERE card_id=?1 AND batch_id=?2 AND item_index=?3").bind(cardId, batchId, itemIndex).first<{ storage_key: string | null }>();
  if (existing) return existing.storage_key ? { reserved: false, existingStorageKey: existing.storage_key } : { reserved: false };
  const inserted = await db.prepare("INSERT INTO gallery_upload_batch_items (card_id,batch_id,item_index) SELECT ?1,?2,?3 WHERE EXISTS (SELECT 1 FROM gallery_upload_batches WHERE card_id=?1 AND batch_id=?2 AND photo_count=?4 AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND NOT EXISTS (SELECT 1 FROM gallery_upload_batch_items WHERE card_id=?1 AND batch_id=?2 AND item_index=?3) RETURNING item_index").bind(cardId, batchId, itemIndex, photoCount).first<{ item_index: number }>();
  return { reserved: Boolean(inserted) };
}

export async function setGalleryBatchItemStorage(cardId: string, batchId: string, itemIndex: number, storageKey: string, database?: D1Database): Promise<void> {
  const result = await requireDatabase(database).prepare("UPDATE gallery_upload_batch_items SET storage_key=?4 WHERE card_id=?1 AND batch_id=?2 AND item_index=?3 AND storage_key IS NULL").bind(cardId, batchId, itemIndex, storageKey).run();
  if (result.meta.changes !== 1) throw new Error("Gallery upload slot was already used.");
}

export async function releaseGalleryBatchItem(cardId: string, batchId: string, itemIndex: number, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("DELETE FROM gallery_upload_batch_items WHERE card_id=?1 AND batch_id=?2 AND item_index=?3 AND storage_key IS NULL").bind(cardId, batchId, itemIndex).run();
}

export async function removeGalleryBatchItemsByStorage(storageKey: string, cardId: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("DELETE FROM gallery_upload_batch_items WHERE card_id=?1 AND storage_key=?2").bind(cardId, storageKey).run();
}

export async function queueUnreferencedGalleryMedia(cardId: string, storageKey: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("INSERT OR IGNORE INTO media_cleanup_queue (storage_key,card_id) VALUES (?1,?2)").bind(storageKey, cardId).run();
}

export async function listPublicGalleryAlbums(cardId: string, database?: D1Database): Promise<GalleryAlbumSummary[]> {
  const result = await requireDatabase(database).prepare("SELECT a.id,a.title,a.description,a.sort_order,a.cover_photo_id,COUNT(p.id) AS photo_count,COALESCE(cover.storage_key,first_photo.storage_key) AS cover_storage_key,COALESCE(cover.width,first_photo.width) AS cover_width,COALESCE(cover.height,first_photo.height) AS cover_height FROM gallery_albums a LEFT JOIN gallery_photos p ON p.album_id=a.id AND p.card_id=a.card_id LEFT JOIN gallery_photos cover ON cover.id=a.cover_photo_id AND cover.album_id=a.id AND cover.card_id=a.card_id LEFT JOIN gallery_photos first_photo ON first_photo.id=(SELECT f.id FROM gallery_photos f WHERE f.album_id=a.id AND f.card_id=a.card_id ORDER BY f.sort_order,f.created_at LIMIT 1) WHERE a.card_id=?1 GROUP BY a.id ORDER BY a.sort_order,a.created_at LIMIT 10").bind(cardId).all<{ id: string; title: string; description: string; sort_order: number; cover_photo_id: string | null; photo_count: number; cover_storage_key: string | null; cover_width: number | null; cover_height: number | null }>();
  return (result.results ?? []).map((row) => ({ id: row.id, title: row.title, description: row.description, sortOrder: row.sort_order, photoCount: row.photo_count, coverPhotoId: row.cover_photo_id, coverImageUrl: row.cover_storage_key ? mediaUrlForKey(row.cover_storage_key) : null, coverWidth: row.cover_width, coverHeight: row.cover_height }));
}

export async function listPublicGalleryPreview(cardId: string, limit = 100, database?: D1Database): Promise<GalleryPreviewPhoto[]> {
  const result = await requireDatabase(database).prepare("SELECT p.id,p.album_id,p.storage_key,p.caption,p.width,p.height FROM gallery_photos p JOIN gallery_albums a ON a.id=p.album_id AND a.card_id=p.card_id WHERE p.card_id=?1 ORDER BY a.sort_order,a.created_at,p.sort_order,p.created_at LIMIT ?2").bind(cardId, Math.max(0, Math.min(100, limit))).all<{ id: string; album_id: string; storage_key: string; caption: string; width: number; height: number }>();
  return (result.results ?? []).map((row) => ({ id: row.id, albumId: row.album_id, imageUrl: mediaUrlForKey(row.storage_key), caption: row.caption, width: row.width, height: row.height }));
}

export async function listPublicGalleryPhotos(cardId: string, albumId: string, offset = 0, limit = 24, database?: D1Database) {
  const result = await requireDatabase(database).prepare("SELECT p.id,p.storage_key,p.caption,p.sort_order,p.width,p.height FROM gallery_photos p JOIN gallery_albums a ON a.id=p.album_id AND a.card_id=p.card_id WHERE p.card_id=?1 AND p.album_id=?2 ORDER BY p.sort_order,p.created_at LIMIT ?3 OFFSET ?4").bind(cardId, albumId, Math.max(1, Math.min(24, limit)), Math.max(0, Math.min(100, offset))).all<{ id: string; storage_key: string; caption: string; sort_order: number; width: number; height: number }>();
  return (result.results ?? []).map((row) => ({ id: row.id, imageUrl: mediaUrlForKey(row.storage_key), caption: row.caption, sortOrder: row.sort_order, width: row.width, height: row.height }));
}

export async function getGalleryPhotoByStorageKey(storageKey: string, database?: D1Database): Promise<{ cardId: string; albumId: string; photoId: string } | null> {
  return await requireDatabase(database).prepare("SELECT card_id AS cardId,album_id AS albumId,id AS photoId FROM gallery_photos WHERE storage_key=?1 LIMIT 1").bind(storageKey).first<{ cardId: string; albumId: string; photoId: string }>() ?? null;
}

export async function getStagedGalleryMedia(cardId: string, storageKey: string, database?: D1Database): Promise<boolean> {
  return Boolean(await requireDatabase(database).prepare("SELECT 1 AS found FROM staged_media WHERE card_id=?1 AND storage_key=?2 AND media_kind='gallery' AND cleanup_token IS NULL").bind(cardId, storageKey).first());
}

export async function galleryWriteStatements(cardId: string, albums: GalleryAlbum[], currentAlbums: GalleryAlbum[], database?: D1Database) {
  const db = requireDatabase(database);
  const json = JSON.stringify(albums.map((album) => ({ ...album, photos: album.photos.map((photo) => ({ ...photo })) })));
  const incomingKeys = new Set(albums.flatMap((album) => album.photos.map((photo) => photo.storageKey)));
  const removedMediaKeys = [...new Set(currentAlbums.flatMap((album) => album.photos.map((photo) => photo.storageKey)).filter((key) => !incomingKeys.has(key)))];
  const statements = [
    db.prepare("DELETE FROM gallery_photos WHERE card_id=?1 AND id NOT IN (SELECT json_extract(photo.value,'$.id') FROM json_each(?2) AS album CROSS JOIN json_each(album.value,'$.photos') AS photo)").bind(cardId, json),
    db.prepare("DELETE FROM gallery_albums WHERE card_id=?1 AND id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?2))").bind(cardId, json),
    db.prepare("INSERT INTO gallery_albums (id,card_id,title,description,sort_order,cover_photo_id) SELECT json_extract(value,'$.id'),?2,json_extract(value,'$.title'),json_extract(value,'$.description'),json_extract(value,'$.sortOrder'),NULL FROM json_each(?1) WHERE 1 ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,sort_order=excluded.sort_order,cover_photo_id=NULL,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE gallery_albums.card_id=excluded.card_id").bind(json, cardId),
    db.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,caption,sort_order,width,height) SELECT json_extract(photo.value,'$.id'),json_extract(album.value,'$.id'),?2,json_extract(photo.value,'$.storageKey'),json_extract(photo.value,'$.caption'),json_extract(photo.value,'$.sortOrder'),json_extract(photo.value,'$.width'),json_extract(photo.value,'$.height') FROM json_each(?1) AS album CROSS JOIN json_each(album.value,'$.photos') AS photo WHERE 1 AND (EXISTS (SELECT 1 FROM staged_media s WHERE s.card_id=?2 AND s.storage_key=json_extract(photo.value,'$.storageKey') AND s.media_kind='gallery' AND s.cleanup_token IS NULL) OR EXISTS (SELECT 1 FROM gallery_photos current WHERE current.card_id=?2 AND current.storage_key=json_extract(photo.value,'$.storageKey'))) ON CONFLICT(id) DO UPDATE SET album_id=excluded.album_id,storage_key=excluded.storage_key,caption=excluded.caption,sort_order=excluded.sort_order,width=excluded.width,height=excluded.height,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE gallery_photos.card_id=excluded.card_id AND NOT EXISTS (SELECT 1 FROM media_cleanup_queue q WHERE q.card_id=excluded.card_id AND q.storage_key=excluded.storage_key)").bind(json, cardId),
    db.prepare("UPDATE gallery_albums SET cover_photo_id=(SELECT json_extract(album.value,'$.coverPhotoId') FROM json_each(?2) AS album WHERE json_extract(album.value,'$.id')=gallery_albums.id),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE card_id=?1").bind(cardId, json),
    db.prepare("DELETE FROM staged_media WHERE card_id=?1 AND media_kind='gallery' AND storage_key IN (SELECT json_extract(photo.value,'$.storageKey') FROM json_each(?2) AS album CROSS JOIN json_each(album.value,'$.photos') AS photo)").bind(cardId, json),
    db.prepare("INSERT INTO gallery_albums (id,card_id,title,description,sort_order) SELECT '__gallery_save_conflict__',?1,'','',0 WHERE (SELECT COUNT(*) FROM gallery_albums WHERE card_id=?1)!=(SELECT COUNT(*) FROM json_each(?2)) OR (SELECT COUNT(*) FROM gallery_photos WHERE card_id=?1)!=(SELECT COALESCE(SUM(json_array_length(json_extract(value,'$.photos'))),0) FROM json_each(?2))").bind(cardId, json),
  ];
  for (const key of removedMediaKeys) {
    statements.push(db.prepare("INSERT OR IGNORE INTO media_cleanup_queue (storage_key,card_id) SELECT ?1,?2 WHERE NOT EXISTS (SELECT 1 FROM public_profiles p WHERE p.card_id=?2 AND (p.profile_image_url=?3 OR p.cover_image_url=?3 OR p.business_logo_url=?3 OR p.resume_storage_key=?1 OR EXISTS (SELECT 1 FROM payment_methods pm WHERE pm.profile_id=p.id AND pm.storage_key=?1) OR EXISTS (SELECT 1 FROM portfolio_images pi WHERE pi.profile_id=p.id AND pi.storage_key=?1) OR EXISTS (SELECT 1 FROM portfolio_project_images ppi JOIN portfolio_projects pp ON pp.id=ppi.project_id WHERE pp.profile_id=p.id AND ppi.storage_key=?1) OR EXISTS (SELECT 1 FROM gallery_photos gp WHERE gp.card_id=?2 AND gp.storage_key=?1)))").bind(key, cardId, mediaUrlForKey(key)));
  }
  return { statements, removedMediaKeys };
}
