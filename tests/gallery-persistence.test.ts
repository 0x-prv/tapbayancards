import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { NextRequest } from "next/server";
import { PNG } from "pngjs";
import jpeg from "jpeg-js";
import { prepareOwnerSession } from "../src/lib/auth/owner-session-token.ts";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { getGalleryCapacity, listOwnerGallery } from "../src/lib/db/gallery.ts";
import { registerStagedMedia } from "../src/lib/db/staged-media.ts";
import { getMediaObject, mediaUrlForKey } from "../src/lib/storage/r2.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "../src/types/profile-sections.ts";
import { POST as uploadPost, DELETE as uploadDelete } from "../src/app/api/upload/route.ts";
import { PUT as ownerProfilePut } from "../src/app/api/owner/profile/route.ts";
import { GET as publicProfileGet } from "../src/app/api/profiles/[id]/route.ts";
import { GET as mediaGet } from "../src/app/api/media/[...key]/route.ts";
import { runScheduledCleanup } from "../src/lib/maintenance/scheduled-cleanup.ts";
import { GET as galleryAlbumGet } from "../src/app/api/gallery/[slug]/[albumId]/route.ts";
import { ownerGallerySnapshotSchema } from "../src/lib/validation/owner.ts";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

function fixture() {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  const database = {
    prepare(sql: string) { let values: unknown[] = []; return { bind(...next: unknown[]) { values = next; return this; }, run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; }, first() { return sqlite.prepare(sql).get(...values as SqlValue[]) ?? null; }, all() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) }; } }; },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) { sqlite.exec("BEGIN"); try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } },
  };
  for (const id of ["gallery-a", "gallery-b"]) {
    sqlite.prepare("INSERT INTO nfc_cards (id,card_code,public_slug,industry_id,status) VALUES (?,?,?,?,?)").run(id, id.toUpperCase(), `slug-${id}`, "freelancer", "active");
    sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run(`profile-${id}`, id, `slug-${id}`, `Owner ${id}`, "Photographer", "Studio", "freelancer", "light", "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
    sqlite.prepare("INSERT INTO owner_credentials (id,card_id,credential_hash,claimed_at) VALUES (?,?,?,?)").run(`credential-${id}`, id, `hash-${id}`, "2020-01-01T00:00:00.000Z");
  }
  return { sqlite, database: database as unknown as D1Database };
}

function imageBytes(width = 180, height = 120): Uint8Array {
  const image = new PNG({ width, height });
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const at = (y * width + x) * 4; image.data[at] = x % 255; image.data[at + 1] = y % 255; image.data[at + 2] = 155; image.data[at + 3] = 255; }
  return PNG.sync.write(image);
}

function jpegBytes(width = 180, height = 120): Uint8Array {
  const image = new PNG({ width, height });
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const at = (y * width + x) * 4; image.data[at] = x % 255; image.data[at + 1] = y % 255; image.data[at + 2] = 155; image.data[at + 3] = 255; }
  return jpeg.encode({ data: image.data, width, height }, 80).data;
}

function profileInput(owner: string, enabled: boolean) {
  const config = createDefaultSectionConfig();
  config.sections = config.sections.map((section) => section.id === "gallery" ? { ...section, enabled } : section);
  return profileFieldsSchema.parse({ name: `Owner ${owner}`, title: "Photographer", business: "Studio", bio: "", industry: "freelancer", contact: { phone: "123", email: `${owner}@example.com` }, sectionsConfig: config, sectionContent: createEmptySectionContent() });
}

function ownerRequest(url: string, method: string, token: string, body: BodyInit, type?: string) {
  const headers = new Headers({ origin: "https://local.test", cookie: `tapbayan_owner_session=${token}` });
  if (type) headers.set("content-type", type);
  return new NextRequest(url, { method, headers, body });
}

test("two owners upload, retry, save atomically, and publish only their own enabled Gallery photos", async () => {
  const { sqlite, database } = fixture();
  const stored = new Map<string, { bytes: ArrayBuffer; type: string }>();
  const bucket = {
    async put(key: string, bytes: ArrayBuffer, options: { httpMetadata: { contentType: string } }) { stored.set(key, { bytes, type: options.httpMetadata.contentType }); },
    async delete(key: string) { stored.delete(key); },
    async get(key: string) { const value = stored.get(key); return value ? { arrayBuffer: async () => value.bytes, body: new Blob([value.bytes]).stream(), httpEtag: `etag-${key}`, httpMetadata: { contentType: value.type } } : null; },
  };
  const contextKey = Symbol.for("__cloudflare-context__"); const oldContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database, MEDIA_BUCKET: bucket } };
  const sessions = await Promise.all(["gallery-a", "gallery-b"].map((id) => prepareOwnerSession(id)));
  for (const session of sessions) sqlite.prepare("INSERT INTO owner_sessions (id,card_id,token_hash,expires_at) VALUES (?,?,?,?)").run(session.session.sessionId, session.session.cardId, session.tokenHash, session.session.expiresAt);
  const uploads: Array<{ storageKey: string; imageUrl: string; width: number; height: number }> = [];
  try {
    const retryBatch = crypto.randomUUID();
    const brokenForm = new FormData(); brokenForm.set("kind", "gallery"); brokenForm.set("batchId", retryBatch); brokenForm.set("photoCount", "1"); brokenForm.set("itemIndex", "0"); brokenForm.set("file", new File([new Uint8Array([1, 2, 3])], "broken.jpeg", { type: "image/jpeg" }));
    assert.equal((await uploadPost(ownerRequest("https://local.test/api/upload", "POST", sessions[0]!.token, brokenForm))).status, 400);
    const truncatedJpeg = jpegBytes();
    const jpegForm = new FormData(); jpegForm.set("kind", "gallery"); jpegForm.set("batchId", crypto.randomUUID()); jpegForm.set("photoCount", "1"); jpegForm.set("itemIndex", "0"); jpegForm.set("file", new File([truncatedJpeg.slice(0, -2)], "truncated.jpg", { type: "image/jpeg" }));
    assert.equal((await uploadPost(ownerRequest("https://local.test/api/upload", "POST", sessions[0]!.token, jpegForm))).status, 400);
    const badPng = imageBytes(); badPng[badPng.length - 1] ^= 1;
    const pngForm = new FormData(); pngForm.set("kind", "gallery"); pngForm.set("batchId", crypto.randomUUID()); pngForm.set("photoCount", "1"); pngForm.set("itemIndex", "0"); pngForm.set("file", new File([badPng.buffer.slice(badPng.byteOffset, badPng.byteOffset + badPng.byteLength) as ArrayBuffer], "bad-crc.png", { type: "image/png" }));
    assert.equal((await uploadPost(ownerRequest("https://local.test/api/upload", "POST", sessions[0]!.token, pngForm))).status, 400);
    const retryForm = new FormData(); retryForm.set("kind", "gallery"); retryForm.set("batchId", retryBatch); retryForm.set("photoCount", "1"); retryForm.set("itemIndex", "0"); const retryBytes = imageBytes(); retryForm.set("file", new File([retryBytes.buffer.slice(retryBytes.byteOffset, retryBytes.byteOffset + retryBytes.byteLength) as ArrayBuffer], "valid.png", { type: "image/png" }));
    const retried = await uploadPost(ownerRequest("https://local.test/api/upload", "POST", sessions[0]!.token, retryForm));
    assert.equal(retried.status, 200, "a failed slot can be retried with a valid image");
    const retriedPhoto = await retried.json() as { storageKey: string };
    const duplicateRetry = await uploadPost(ownerRequest("https://local.test/api/upload", "POST", sessions[0]!.token, retryForm));
    assert.equal(duplicateRetry.status, 200);
    assert.equal((await duplicateRetry.json() as { storageKey: string }).storageKey, retriedPhoto.storageKey);
    assert.equal(stored.size, 1, "retrying a successful server slot does not create a second R2 object");
    assert.equal((await uploadDelete(ownerRequest("https://local.test/api/upload", "DELETE", sessions[0]!.token, JSON.stringify({ storageKey: retriedPhoto.storageKey }), "application/json"))).status, 200);
    for (const [index, session] of sessions.entries()) {
      const form = new FormData(); form.set("kind", "gallery"); form.set("batchId", crypto.randomUUID()); form.set("photoCount", "1"); form.set("itemIndex", "0"); const sourceBytes = index === 0 ? imageBytes() : jpegBytes(); form.set("file", new File([sourceBytes.buffer.slice(sourceBytes.byteOffset, sourceBytes.byteOffset + sourceBytes.byteLength) as ArrayBuffer], index === 0 ? "MISLEADING.PNG" : "photo.jpeg", { type: "application/octet-stream" }));
      const response = await uploadPost(ownerRequest("https://local.test/api/upload", "POST", session.token, form));
      assert.equal(response.status, 200);
      const photo = await response.json() as { storageKey: string; imageUrl: string; width: number; height: number };
      assert.match(photo.storageKey, new RegExp(`profiles/${session.session.cardId}/gallery/.*\\.${index === 0 ? "png" : "jpg"}$`));
      assert.equal(stored.get(photo.storageKey)?.type, index === 0 ? "image/png" : "image/jpeg");
      uploads[index] = photo;
    }
    assert.notEqual(uploads[0]!.storageKey, uploads[1]!.storageKey);
    assert.equal(stored.size, 2, "an album cover must reuse its selected photo object");
    const crossRead = await mediaGet(new NextRequest(`https://local.test/api/media/${uploads[0]!.storageKey}`, { headers: { cookie: `tapbayan_owner_session=${sessions[1]!.token}` } }), { params: Promise.resolve({ key: uploads[0]!.storageKey.split("/") }) });
    assert.equal(crossRead.status, 404);
    const crossDelete = await uploadDelete(ownerRequest("https://local.test/api/upload", "DELETE", sessions[1]!.token, JSON.stringify({ storageKey: uploads[0]!.storageKey }), "application/json"));
    assert.equal(crossDelete.status, 400);

    for (const [index, session] of sessions.entries()) {
      const before = await getProfileByCardId(session.session.cardId, database);
      const photo = uploads[index]!;
      const album = { id: `album-${index}`, title: `Selected work ${index}`, description: "Portrait commissions", sortOrder: 0, coverPhotoId: `photo-${index}`, photos: [{ id: `photo-${index}`, storageKey: photo.storageKey, imageUrl: photo.imageUrl, caption: "Studio portrait", sortOrder: 0, width: photo.width, height: photo.height, staged: true }] };
      const body = { cardId: session.session.cardId, expectedUpdatedAt: before!.updatedAt, profile: profileInput(session.session.cardId, true), socialLinks: [], gallery: [album] };
      if (index === 1) {
        const wrongOwnerAlbum = { ...album, id: "foreign-album", coverPhotoId: "foreign-photo", photos: [{ ...album.photos[0]!, id: "foreign-photo", storageKey: uploads[0]!.storageKey, imageUrl: uploads[0]!.imageUrl }] };
        assert.equal((await ownerProfilePut(ownerRequest("https://local.test/api/owner/profile", "PUT", session.token, JSON.stringify({ ...body, gallery: [wrongOwnerAlbum] }), "application/json"))).status, 400);
      }
      if (index === 0) {
        const batch = database.batch.bind(database);
        Object.defineProperty(database, "batch", { configurable: true, value: async () => { throw new Error("simulated save interruption"); } });
        const oldError = console.error; console.error = () => undefined;
        try { assert.equal((await ownerProfilePut(ownerRequest("https://local.test/api/owner/profile", "PUT", session.token, JSON.stringify(body), "application/json"))).status, 500); }
        finally { console.error = oldError; Object.defineProperty(database, "batch", { configurable: true, value: batch }); }
        assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM staged_media WHERE storage_key=?").get(photo.storageKey)?.n, 1);
        assert.equal(stored.has(photo.storageKey), true);
      }
      const saved = await ownerProfilePut(ownerRequest("https://local.test/api/owner/profile", "PUT", session.token, JSON.stringify(body), "application/json"));
      assert.equal(saved.status, 200);
      const rows = await listOwnerGallery(session.session.cardId, database);
      assert.equal(rows[0]?.photos[0]?.caption, "Studio portrait");
      assert.equal(rows[0]?.coverPhotoId, `photo-${index}`);
      assert.equal((await getGalleryCapacity(session.session.cardId, database)).photoCount, 1);
    }
    const publicA = await publicProfileGet(new NextRequest("https://local.test/api/profiles/profile-gallery-a"), { params: Promise.resolve({ id: "profile-gallery-a" }) });
    const publicB = await publicProfileGet(new NextRequest("https://local.test/api/profiles/profile-gallery-b"), { params: Promise.resolve({ id: "profile-gallery-b" }) });
    const aBody = await publicA.json() as { profile: { galleryPreview: Array<{ imageUrl: string }> } };
    const bBody = await publicB.json() as { profile: { galleryPreview: Array<{ imageUrl: string }> } };
    assert.deepEqual(aBody.profile.galleryPreview.map((item) => item.imageUrl), [uploads[0]!.imageUrl]);
    assert.deepEqual(bBody.profile.galleryPreview.map((item) => item.imageUrl), [uploads[1]!.imageUrl]);
    assert.equal(JSON.stringify(aBody).includes(uploads[1]!.storageKey), false);
    const albumApiA = await galleryAlbumGet(new NextRequest("https://local.test/api/gallery/slug-gallery-a/album-0"), { params: Promise.resolve({ slug: "slug-gallery-a", albumId: "album-0" }) });
    const albumApiB = await galleryAlbumGet(new NextRequest("https://local.test/api/gallery/slug-gallery-b/album-1"), { params: Promise.resolve({ slug: "slug-gallery-b", albumId: "album-1" }) });
    assert.equal(albumApiA.status, 200); assert.equal(albumApiB.status, 200);
    assert.deepEqual((await albumApiA.json() as { photos: Array<{ imageUrl: string }> }).photos.map((photo) => photo.imageUrl), [uploads[0]!.imageUrl]);
    const crossAlbumApi = await galleryAlbumGet(new NextRequest("https://local.test/api/gallery/slug-gallery-b/album-0"), { params: Promise.resolve({ slug: "slug-gallery-b", albumId: "album-0" }) });
    assert.equal(crossAlbumApi.status, 404);

    const profileA = await getProfileByCardId("gallery-a", database);
    const hiddenBody = { cardId: "gallery-a", expectedUpdatedAt: profileA!.updatedAt, profile: profileInput("gallery-a", false), socialLinks: [], gallery: await listOwnerGallery("gallery-a", database) };
    assert.equal((await ownerProfilePut(ownerRequest("https://local.test/api/owner/profile", "PUT", sessions[0]!.token, JSON.stringify(hiddenBody), "application/json"))).status, 200);
    const hiddenApi = await publicProfileGet(new NextRequest("https://local.test/api/profiles/profile-gallery-a"), { params: Promise.resolve({ id: "profile-gallery-a" }) });
    const hiddenBodyJson = await hiddenApi.json() as { profile: { galleryPreview: unknown[] } };
    assert.deepEqual(hiddenBodyJson.profile.galleryPreview, []);
    const hiddenMedia = await mediaGet(new NextRequest(`https://local.test/api/media/${uploads[0]!.storageKey}`), { params: Promise.resolve({ key: uploads[0]!.storageKey.split("/") }) });
    assert.equal(hiddenMedia.status, 404);
    assert.equal((await getMediaObject(uploads[1]!.storageKey)) !== null, true);
  } finally {
    if (oldContext === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = oldContext;
  }
});

test("database triggers and owner snapshot enforce Gallery album and photo limits", async () => {
  const { sqlite } = fixture();
  for (let index = 0; index < 10; index++) sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES (?,?,?,?)").run(`album-${index}`, "gallery-a", `Album ${index}`, index);
  assert.throws(() => sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES (?,?,?,?)").run("album-10", "gallery-a", "Too many", 10), /gallery album limit exceeded/);
  sqlite.prepare("DELETE FROM gallery_albums WHERE card_id='gallery-a'").run();
  sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES ('photos','gallery-a','Photos',0)").run();
  for (let index = 0; index < 99; index++) sqlite.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,sort_order,width,height) VALUES (?,?,?,?,?,1,1)").run(`p${index}`, "photos", "gallery-a", `profiles/gallery-a/gallery/${index}.jpg`, index);
  const concurrent = ["p99", "p100"].map((id) => Promise.resolve().then(() => sqlite.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,sort_order,width,height) VALUES (?,?,?, ?,99,1,1)").run(id, "photos", "gallery-a", `profiles/gallery-a/gallery/${id}.jpg`)));
  assert.equal((await Promise.allSettled(concurrent)).filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM gallery_photos WHERE card_id='gallery-a'").get()?.n, 100);
  const photo = { id: "photo", storageKey: "profiles/gallery-a/gallery/p.jpg", imageUrl: "/api/media/profiles/gallery-a/gallery/p.jpg", caption: "", sortOrder: 0, width: 1600, height: 1000 };
  const album = { id: "a", title: "Album", description: "", sortOrder: 0, coverPhotoId: "photo", photos: [photo] };
  assert.equal(ownerGallerySnapshotSchema.safeParse(Array.from({ length: 10 }, (_, i) => ({ ...album, id: `a${i}`, coverPhotoId: null, sortOrder: i, photos: [] }))).success, true);
  assert.equal(ownerGallerySnapshotSchema.safeParse(Array.from({ length: 11 }, (_, i) => ({ ...album, id: `a${i}`, coverPhotoId: null, sortOrder: i, photos: [] }))).success, false);
  assert.equal(ownerGallerySnapshotSchema.safeParse([{ ...album, photos: Array.from({ length: 101 }, (_, i) => ({ ...photo, id: `p${i}`, storageKey: `profiles/gallery-a/gallery/${i}.jpg`, imageUrl: `/api/media/profiles/gallery-a/gallery/${i}.jpg`, sortOrder: i })) }]).success, false);
  assert.equal(createDefaultSectionConfig().sections.find((section) => section.id === "gallery")?.enabled, false);
});

test("migration preserves existing section preferences and adds Gallery disabled", () => {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  const files = readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  for (const file of files.filter((name) => name < "0032_gallery.sql")) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  const previous = createDefaultSectionConfig().sections.filter((section) => section.id !== "gallery" && section.id !== "gaming-ids" && section.id !== "reviews").map((section) => ({ ...section }));
  previous.find((section) => section.id === "projects")!.title = "Selected Projects";
  previous.find((section) => section.id === "skills")!.enabled = false;
  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,industry_id,status) VALUES ('migration-card','MIGRATION-CARD','freelancer','active')").run();
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,sections_config_json,created_at,updated_at) VALUES ('migration-profile','migration-card','migration','Owner','Maker','Studio','freelancer','light',?,'2020-01-01','2020-01-01')").run(JSON.stringify({ version: 1, sections: previous }));
  sqlite.exec(readFileSync(new URL("../migrations/0032_gallery.sql", import.meta.url), "utf8"));
  const saved = JSON.parse(String(sqlite.prepare("SELECT sections_config_json FROM public_profiles WHERE card_id='migration-card'").get()?.sections_config_json)) as { sections: Array<{ id: string; title: string; enabled: boolean }> };
  assert.equal(saved.sections.length, 17);
  assert.equal(saved.sections.find((section) => section.id === "projects")?.title, "Selected Projects");
  assert.equal(saved.sections.find((section) => section.id === "skills")?.enabled, false);
  assert.equal(saved.sections.find((section) => section.id === "gallery")?.enabled, false);
});

test("Gallery migration preserves staged media metadata, indexes, triggers, and card foreign key", () => {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  const files = readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  for (const file of files.filter((name) => name < "0032_gallery.sql")) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,industry_id,status) VALUES ('staged-card','STAGED-CARD','freelancer','active')").run();
  sqlite.prepare("INSERT INTO staged_media (storage_key,card_id,media_kind,byte_size,created_at,expires_at,cleanup_token,cleanup_lease_until) VALUES ('profiles/staged-card/cover/a.jpg','staged-card','cover',123456,'2026-01-02T03:04:05.000Z','2026-01-03T03:04:05.000Z','lease-token','2026-01-02T03:19:05.000Z')").run();
  const beforeIndexes = sqlite.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name='staged_media' ORDER BY name").all();
  const beforeTriggers = sqlite.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name IN ('staged_portfolio_media_to_unified_insert','staged_portfolio_media_to_unified_delete','staged_payment_media_to_unified_insert','staged_payment_media_to_unified_delete') ORDER BY name").all();
  sqlite.exec(readFileSync(new URL("../migrations/0032_gallery.sql", import.meta.url), "utf8"));
  const staged = sqlite.prepare("SELECT storage_key,card_id,media_kind,byte_size,created_at,expires_at,cleanup_token,cleanup_lease_until FROM staged_media").get();
  assert.deepEqual({ ...staged }, { storage_key: "profiles/staged-card/cover/a.jpg", card_id: "staged-card", media_kind: "cover", byte_size: 123456, created_at: "2026-01-02T03:04:05.000Z", expires_at: "2026-01-03T03:04:05.000Z", cleanup_token: "lease-token", cleanup_lease_until: "2026-01-02T03:19:05.000Z" });
  assert.deepEqual(sqlite.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name='staged_media' ORDER BY name").all().map((row) => ({ ...row })), beforeIndexes.map((row) => ({ ...row })));
  assert.deepEqual(sqlite.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name IN ('staged_portfolio_media_to_unified_insert','staged_portfolio_media_to_unified_delete','staged_payment_media_to_unified_insert','staged_payment_media_to_unified_delete') ORDER BY name").all().map((row) => ({ ...row })), beforeTriggers.map((row) => ({ ...row })));
  assert.deepEqual(sqlite.prepare("PRAGMA foreign_key_list(staged_media)").all().map((row) => ({ table: row.table, from: row.from, to: row.to, on_delete: row.on_delete })), [{ table: "nfc_cards", from: "card_id", to: "id", on_delete: "CASCADE" }]);
  assert.deepEqual(sqlite.prepare("PRAGMA foreign_key_check").all(), []);
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key,card_id) VALUES ('profiles/staged-card/portfolio/x.jpg','staged-card')").run();
  assert.equal(sqlite.prepare("SELECT media_kind FROM staged_media WHERE storage_key='profiles/staged-card/portfolio/x.jpg'").get()?.media_kind, "portfolio");
  sqlite.prepare("INSERT INTO staged_payment_media (storage_key,card_id) VALUES ('profiles/staged-card/payment/x.jpg','staged-card')").run();
  assert.equal(sqlite.prepare("SELECT media_kind FROM staged_media WHERE storage_key='profiles/staged-card/payment/x.jpg'").get()?.media_kind, "payment-qr");
});

test("Gallery SQL constraints reject cover, card-move, and upload-batch count bypasses", async () => {
  const { sqlite } = fixture();
  for (let index = 0; index < 10; index++) sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES (?,?,?,?)").run(`a${index}`, "gallery-b", `Album ${index}`, index);
  assert.throws(() => sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES ('upsert-album','gallery-b','Too many',0) ON CONFLICT(id) DO UPDATE SET title=excluded.title").run(), /gallery album limit exceeded/);
  assert.throws(() => sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order,cover_photo_id) VALUES ('bad-cover','gallery-a','Bad cover',0,'foreign-photo')").run(), /gallery cover must belong to its album/);
  sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES ('move-album','gallery-a','Move me',0)").run();
  assert.throws(() => sqlite.prepare("UPDATE gallery_albums SET card_id='gallery-b' WHERE id='move-album'").run(), /gallery album limit exceeded/);
  sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES ('photo-album','gallery-a','Photo album',0)").run();
  for (let index = 0; index < 100; index++) sqlite.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,sort_order,width,height) VALUES (?,?,? ,?, ?,1,1)").run(`b${index}`, "a0", "gallery-b", `profiles/gallery-b/${index}.jpg`, index);
  assert.throws(() => sqlite.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,sort_order,width,height) VALUES ('upsert-photo','a0','gallery-b','profiles/gallery-b/upsert.jpg',0,1,1) ON CONFLICT(id) DO UPDATE SET caption=excluded.caption").run(), /gallery photo limit exceeded/);
  sqlite.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,sort_order,width,height) VALUES ('moving-photo','photo-album','gallery-a','profiles/gallery-a/moving.jpg',0,1,1)").run();
  assert.throws(() => sqlite.prepare("UPDATE gallery_photos SET card_id='gallery-b',album_id='a0' WHERE id='moving-photo'").run(), /gallery photo limit exceeded/);

  sqlite.prepare("INSERT INTO gallery_upload_batches (card_id,batch_id,photo_count) VALUES ('gallery-a','batch-one',1)").run();
  sqlite.prepare("INSERT INTO gallery_upload_batch_items (card_id,batch_id,item_index) VALUES ('gallery-a','batch-one',0)").run();
  assert.throws(() => sqlite.prepare("INSERT INTO gallery_upload_batch_items (card_id,batch_id,item_index) VALUES ('gallery-a','batch-one',1)").run(), /exceeds declared photo_count/);
  assert.throws(() => sqlite.prepare("UPDATE gallery_upload_batch_items SET item_index=2 WHERE card_id='gallery-a' AND batch_id='batch-one'").run(), /exceeds declared photo_count/);
  assert.throws(() => sqlite.prepare("UPDATE gallery_upload_batches SET photo_count=0 WHERE card_id='gallery-a' AND batch_id='batch-one'").run(), /photo_count is immutable/);
  const simultaneous = [1, 2].map((index) => Promise.resolve().then(() => sqlite.prepare("INSERT INTO gallery_upload_batch_items (card_id,batch_id,item_index) VALUES ('gallery-a','batch-one',?)").run(index)));
  const results = await Promise.allSettled(simultaneous);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM gallery_upload_batch_items WHERE card_id='gallery-a' AND batch_id='batch-one'").get()?.n, 1);
});

test("cleanup protects committed Gallery references regardless of visibility and leaves recent staging untouched", async () => {
  const { sqlite, database } = fixture();
  const bucketObjects = new Set(["profiles/gallery-a/gallery/committed.jpg", "profiles/gallery-a/gallery/recent.jpg"]);
  sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,sort_order) VALUES ('a','gallery-a','Hidden album',0)").run();
  sqlite.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,sort_order,width,height) VALUES ('p','a','gallery-a','profiles/gallery-a/gallery/committed.jpg',0,1600,1000)").run();
  sqlite.prepare("UPDATE public_profiles SET sections_config_json=json_set(COALESCE(sections_config_json,'{}'),'$.sections[16].enabled',json('false')) WHERE card_id='gallery-a'").run();
  sqlite.prepare("INSERT INTO media_cleanup_queue (storage_key,card_id) VALUES (?,?)").run("profiles/gallery-a/gallery/committed.jpg", "gallery-a");
  await registerStagedMedia("gallery-a", "profiles/gallery-a/gallery/recent.jpg", "gallery", 100, database);
  const bucket = { async delete(key: string) { bucketObjects.delete(key); }, async list() { return { objects: [] }; } };
  const result = await runScheduledCleanup(database, bucket as never, new Date());
  assert.equal(bucketObjects.has("profiles/gallery-a/gallery/committed.jpg"), true);
  assert.equal(bucketObjects.has("profiles/gallery-a/gallery/recent.jpg"), true);
  assert.equal(result.replacedMedia.retained, 1);
});

test("expired staged cleanup lease blocks a concurrent Gallery save from referencing the object being deleted", async () => {
  const { sqlite, database } = fixture();
  const key = "profiles/gallery-a/gallery/expired.jpg";
  const before = await getProfileByCardId("gallery-a", database);
  await registerStagedMedia("gallery-a", key, "gallery", 100, database);
  sqlite.prepare("UPDATE staged_media SET expires_at='2020-01-01T00:00:00.000Z' WHERE storage_key=?").run(key);
  const objectExists = new Set([key]);
  const album = { id: "race-album", title: "Race test", description: "", sortOrder: 0, coverPhotoId: "race-photo", photos: [{ id: "race-photo", storageKey: key, imageUrl: mediaUrlForKey(key), caption: "", sortOrder: 0, width: 1600, height: 1000 }] };
  const bucket = { async delete(storageKey: string) {
    await assert.rejects(saveOwnerProfile("gallery-a", profileInput("gallery-a", true), [], "owner-session", database, { gallery: [album], expectedUpdatedAt: before!.updatedAt }));
    objectExists.delete(storageKey);
  } };
  const result = await runScheduledCleanup(database, bucket as never, new Date());
  assert.equal(result.deleted, 1);
  assert.equal(objectExists.has(key), false);
  assert.equal((await listOwnerGallery("gallery-a", database)).length, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM staged_media WHERE storage_key=?").get(key)?.n, 0);
});
