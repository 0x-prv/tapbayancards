import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { NextRequest } from "next/server";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { cleanExpiredStagedMedia, runScheduledCleanup } from "../src/lib/maintenance/scheduled-cleanup.ts";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { registerStagedMedia, StagedMediaCapacityError, MAX_STAGED_MEDIA_BYTES, MAX_STAGED_MEDIA_COUNT } from "../src/lib/db/staged-media.ts";
import { reserveOwnerUpload } from "../src/lib/db/upload-rate-limit.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { GET as googleStart } from "../src/app/api/auth/google/start/route.ts";

type SqlValue = string | number | null;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

function fixture() {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,industry_id,status) VALUES ('card-a','A','barbershop','active')").run();
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,created_at,updated_at) VALUES ('profile-a','card-a','owner-a','Owner','Maker','Studio','barbershop','light','2020-01-01T00:00:00.000Z','2020-01-01T00:00:00.000Z')").run();
  const database = {
    prepare(sql: string) { let values: unknown[] = []; return { bind(...next: unknown[]) { values = next; return this; }, run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; }, first() { return sqlite.prepare(sql).get(...values as SqlValue[]) ?? null; }, all() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) }; } }; },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) { sqlite.exec("BEGIN"); try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } },
  };
  return { sqlite, database: database as unknown as D1Database };
}

function bucketFixture(failOnceFor = "") {
  const keys = new Set<string>(); let didFail = false;
  const bucket = { async put(key: string) { keys.add(key); }, async delete(key: string) { if (key === failOnceFor && !didFail) { didFail = true; throw new Error("simulated R2 interruption"); } keys.delete(key); }, async get(key: string) { return keys.has(key) ? {} : null; } };
  return { bucket: bucket as unknown as R2Bucket, keys };
}

test("staged cleanup expires only abandoned media and retries partial R2 failures", async () => {
  const { sqlite, database } = fixture();
  const now = new Date("2026-11-28T12:00:00.000Z");
  const orphan = "profiles/card-a/portfolio/orphan.png";
  const committed = "profiles/card-a/payment-qr/committed.png";
  const recent = "profiles/card-a/profile/recent.png";
  const retry = "profiles/card-a/cover/retry.png";
  const bucketState = bucketFixture(retry);
  for (const key of [orphan, committed, recent, retry]) bucketState.keys.add(key);
  const expired = new Date(now.getTime() - 25 * 60 * 60_000).toISOString();
  const recentCreated = new Date(now.getTime() - 60 * 60_000).toISOString();
  for (const [key, kind, created, expires] of [[orphan, "portfolio", expired, new Date(now.getTime() - 60 * 60_000).toISOString()], [committed, "payment-qr", expired, new Date(now.getTime() - 60 * 60_000).toISOString()], [recent, "profile", recentCreated, new Date(now.getTime() + 23 * 60 * 60_000).toISOString()], [retry, "cover", expired, new Date(now.getTime() - 60 * 60_000).toISOString()]] as const) {
    sqlite.prepare("INSERT INTO staged_media (storage_key,card_id,media_kind,created_at,expires_at) VALUES (?,?,?,?,?)").run(key, "card-a", kind, created, expires);
  }
  sqlite.prepare("INSERT INTO payment_methods (profile_id,method,storage_key,enabled) VALUES ('profile-a','gcash',?,1)").run(committed);
  const first = await cleanExpiredStagedMedia(database, bucketState.bucket, now);
  assert.equal(first.claimed, 3);
  assert.equal(first.deleted, 1);
  assert.equal(first.retained, 1);
  assert.equal(first.retriableFailures, 1);
  assert.equal(bucketState.keys.has(orphan), false);
  assert.equal(bucketState.keys.has(committed), true);
  assert.equal(bucketState.keys.has(recent), true);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM staged_media WHERE storage_key=?").get(recent)?.found, 1);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM staged_media WHERE storage_key=?").get(committed)?.found, undefined);
  assert.ok(sqlite.prepare("SELECT cleanup_lease_until FROM staged_media WHERE storage_key=?").get(retry)?.cleanup_lease_until);
  const retryResult = await cleanExpiredStagedMedia(database, bucketState.bucket, new Date(now.getTime() + 16 * 60_000));
  assert.equal(retryResult.deleted, 1);
  assert.equal(bucketState.keys.has(retry), false);
});

test("cleanup preserves a 100-attempt hourly upload window after the ten-minute window expires", async () => {
  const { sqlite, database } = fixture();
  const now = new Date("2026-11-28T11:15:00.000Z");
  sqlite.prepare("INSERT INTO owner_upload_rate_limits (card_id,window_started_at,request_count,stored_count,reserved_count,hour_started_at,hour_request_count,hour_stored_count,hour_reserved_count) VALUES ('card-a','2026-11-28T11:00:00.000Z',30,30,0,'2026-11-28T11:00:00.000Z',100,100,0)").run();
  await runScheduledCleanup(database, bucketFixture().bucket, now);
  const retained = sqlite.prepare("SELECT hour_request_count FROM owner_upload_rate_limits WHERE card_id='card-a'").get();
  assert.equal(retained?.hour_request_count, 100);
  const blocked = await reserveOwnerUpload("card-a", now, database);
  assert.equal(blocked.reservation, null);
  assert.equal(blocked.retryAfterSeconds, 45 * 60);
});

test("cleanup protects committed media referenced in hidden section JSON", async () => {
  const { sqlite, database } = fixture();
  const now = new Date("2026-11-28T12:00:00.000Z");
  const references = [
    "profiles/card-a/profile/current.png",
    "profiles/card-a/cover/current.png",
    "profiles/card-a/business-logo/current.png",
    "profiles/card-a/resume/current.pdf",
    "profiles/card-a/payment-qr/current.png",
    "profiles/card-a/portfolio/legacy.png",
    "profiles/card-a/portfolio/project.png",
    "profiles/card-a/highlights/highlight.png",
    "profiles/card-a/products/product.webp",
    "profiles/card-a/custom/custom-section.png",
  ];
  sqlite.prepare("UPDATE public_profiles SET profile_image_url=?,cover_image_url=?,business_logo_url=?,resume_storage_key=? WHERE card_id='card-a'").run(`/api/media/${references[0]}`, `/api/media/${references[1]}`, `/api/media/${references[2]}`, references[3]);
  sqlite.prepare("INSERT INTO payment_methods (profile_id,method,storage_key,enabled) VALUES ('profile-a','gcash',?,0)").run(references[4]);
  sqlite.prepare("INSERT INTO portfolio_images (id,profile_id,storage_key,image_url,title,alt_text,sort_order) VALUES ('legacy-image','profile-a',?,?, '', '', 0)").run(references[5], `/api/media/${references[5]}`);
  sqlite.prepare("INSERT INTO portfolio_projects (id,profile_id,title,category,description,featured,sort_order) VALUES ('project-a','profile-a','Project','Work','',0,0)").run();
  sqlite.prepare("INSERT INTO portfolio_project_images (id,project_id,storage_key,image_url,alt_text,sort_order) VALUES ('project-image','project-a',?,?, '', 0)").run(references[6], `/api/media/${references[6]}`);
  sqlite.prepare("UPDATE public_profiles SET sections_config_json=?,section_content_json=? WHERE card_id='card-a'").run(
    JSON.stringify({ version: 1, sections: [{ id: "projects", type: "projects", enabled: false }, { id: "highlights", type: "highlights", enabled: false }, { id: "products", type: "products", enabled: false }, { id: "custom-hidden", type: "custom", enabled: false }] }),
    JSON.stringify({ version: 1, highlights: [{ image: { storageKey: references[7] } }], products: [{ imageUrl: `/api/media/${references[8]}` }], customSections: [{ id: "custom-hidden", links: [{ url: `/api/media/${references[9]}` }] }] }),
  );
  const storage = bucketFixture();
  for (const key of references) {
    storage.keys.add(key);
    const expired = new Date(now.getTime() - 25 * 60 * 60_000).toISOString();
    sqlite.prepare("INSERT INTO staged_media (storage_key,card_id,media_kind,created_at,expires_at) VALUES (?, 'card-a','profile',?,?)").run(key, expired, new Date(now.getTime() - 60 * 60_000).toISOString());
    sqlite.prepare("INSERT INTO media_cleanup_queue (storage_key,card_id) VALUES (?, 'card-a')").run(key);
  }
  const result = await runScheduledCleanup(database, storage.bucket, now);
  assert.equal(result.retained, references.length);
  assert.equal(result.replacedMedia.retained, references.length);
  for (const key of references) {
    assert.equal(storage.keys.has(key), true);
    assert.equal(sqlite.prepare("SELECT 1 AS found FROM staged_media WHERE storage_key=?").get(key)?.found, undefined);
    assert.equal(sqlite.prepare("SELECT 1 AS found FROM media_cleanup_queue WHERE storage_key=?").get(key)?.found, undefined);
  }
});

test("scheduled cleanup removes expired auth and rate rows while retaining active sessions and recovery links", async () => {
  const { sqlite, database } = fixture();
  const now = new Date("2026-11-28T12:00:00.000Z");
  sqlite.prepare("INSERT INTO owner_credentials (id,card_id,credential_hash,claimed_at) VALUES ('cred','card-a','hash','2020-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO owner_sessions (id,card_id,token_hash,expires_at) VALUES ('expired','card-a','expired-hash','2020-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO owner_sessions (id,card_id,token_hash,expires_at) VALUES ('active','card-a','active-hash','2027-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO admin_users (id,email,password_hash) VALUES ('admin','admin@example.test','hash')").run();
  sqlite.prepare("INSERT INTO admin_sessions (id,admin_user_id,token_hash,expires_at) VALUES ('admin-expired','admin','admin-expired','2020-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO google_oauth_transactions (state_hash,nonce_value,code_verifier,purpose,return_path,expires_at) VALUES ('expired-state','n','v','recover','/recover','2020-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO google_oauth_transactions (state_hash,nonce_value,code_verifier,purpose,return_path,expires_at) VALUES ('active-state','n','v','recover','/recover','2027-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO google_recovery_grants (token_hash,google_sub,expires_at) VALUES ('expired-grant','google','2020-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO owner_recovery_tokens (id,card_id,token_hash,expires_at,created_by_admin_id) VALUES ('permanent-link','card-a','safe-recovery','2099-01-01T00:00:00.000Z','admin')").run();
  sqlite.prepare("INSERT INTO google_recovery_rate_limits (key_hash,window_started_at,request_count) VALUES ('old-rate','2026-11-28T11:00:00.000Z',5)").run();
  const bucketState = bucketFixture();
  await runScheduledCleanup(database, bucketState.bucket, now);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM owner_sessions WHERE id='expired'").get()?.found, undefined);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM owner_sessions WHERE id='active'").get()?.found, 1);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM admin_sessions WHERE id='admin-expired'").get()?.found, undefined);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM google_oauth_transactions WHERE state_hash='expired-state'").get()?.found, undefined);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM google_oauth_transactions WHERE state_hash='active-state'").get()?.found, 1);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM owner_recovery_tokens WHERE id='permanent-link'").get()?.found, 1);
});

test("a save cannot commit media while scheduled cleanup holds its lease", async () => {
  const { sqlite, database } = fixture();
  const now = new Date("2026-11-28T12:00:00.000Z");
  const key = "profiles/card-a/payment-qr/leased.png";
  const expired = new Date(now.getTime() - 25 * 60 * 60_000).toISOString();
  sqlite.prepare("INSERT INTO staged_media (storage_key,card_id,media_kind,created_at,expires_at) VALUES (?,?,?,?,?)").run(key, "card-a", "payment-qr", expired, new Date(now.getTime() - 60 * 60_000).toISOString());
  sqlite.prepare("INSERT INTO staged_payment_media (storage_key,card_id,created_at) VALUES (?,?,?)").run(key, "card-a", expired);
  let signalDelete!: () => void; let releaseDelete!: () => void;
  const deleting = new Promise<void>((resolve) => { signalDelete = resolve; });
  const gate = new Promise<void>((resolve) => { releaseDelete = resolve; });
  const storage = bucketFixture(); storage.keys.add(key);
  const bucket = { async delete(storageKey: string) { signalDelete(); await gate; storage.keys.delete(storageKey); } } as unknown as R2Bucket;
  const cleaning = cleanExpiredStagedMedia(database, bucket, now);
  await deleting;
  const before = await getProfileByCardId("card-a", database);
  const profile = profileFieldsSchema.parse({ name: "Owner", title: "Maker", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.test" }, receivePayments: { enabled: true, methods: [{ method: "gcash", storageKey: key, imageUrl: "/api/media/" + key, enabled: true }] } });
  await assert.rejects(saveOwnerProfile("card-a", profile, [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt }));
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM payment_methods").get()?.count, 0);
  releaseDelete();
  const result = await cleaning;
  assert.equal(result.deleted, 1);
  assert.equal(storage.keys.has(key), false);
});

test("a concurrent save cannot reattach media while replaced-media cleanup holds its lease", async () => {
  const { sqlite, database } = fixture();
  const now = new Date("2026-11-28T12:00:00.000Z");
  const key = "profiles/card-a/profile/queued.png";
  sqlite.prepare("INSERT INTO staged_media (storage_key,card_id,media_kind,created_at,expires_at) VALUES (?, 'card-a','profile',?,?)").run(key, now.toISOString(), new Date(now.getTime() + 24 * 60 * 60_000).toISOString());
  sqlite.prepare("INSERT INTO media_cleanup_queue (storage_key,card_id) VALUES (?, 'card-a')").run(key);
  let signalDelete!: () => void; let releaseDelete!: () => void;
  const deleting = new Promise<void>((resolve) => { signalDelete = resolve; });
  const gate = new Promise<void>((resolve) => { releaseDelete = resolve; });
  const storage = bucketFixture(); storage.keys.add(key);
  const bucket = { async delete(storageKey: string) { signalDelete(); await gate; storage.keys.delete(storageKey); } } as unknown as R2Bucket;
  const cleaning = runScheduledCleanup(database, bucket, now);
  await deleting;
  const before = await getProfileByCardId("card-a", database);
  const profile = profileFieldsSchema.parse({ name: "Owner", title: "Maker", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.test" }, profileImageUrl: `/api/media/${key}` });
  await assert.rejects(saveOwnerProfile("card-a", profile, [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt }));
  assert.equal(sqlite.prepare("SELECT profile_image_url FROM public_profiles WHERE card_id='card-a'").get()?.profile_image_url, null);
  releaseDelete();
  const result = await cleaning;
  assert.equal(result.replacedMedia.deleted, 1);
  assert.equal(storage.keys.has(key), false);
});

test("replacement cleanup rechecks committed references and safely retries failed R2 deletion", async () => {
  const { sqlite, database } = fixture();
  const now = new Date("2026-11-28T12:00:00.000Z");
  const stillUsed = "profiles/card-a/profile/current.png";
  const replaced = "profiles/card-a/cover/replaced.webp";
  sqlite.prepare("UPDATE public_profiles SET profile_image_url=? WHERE card_id='card-a'").run(`/api/media/${stillUsed}`);
  sqlite.prepare("INSERT INTO media_cleanup_queue (storage_key,card_id) VALUES (?,?),(?,?)").run(stillUsed, "card-a", replaced, "card-a");
  const storage = bucketFixture(replaced);
  storage.keys.add(stillUsed); storage.keys.add(replaced);
  const first = await runScheduledCleanup(database, storage.bucket, now);
  assert.equal(first.replacedMedia.claimed, 2);
  assert.equal(first.replacedMedia.retained, 1);
  assert.equal(first.replacedMedia.retriableFailures, 1);
  assert.equal(storage.keys.has(stillUsed), true);
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM media_cleanup_queue WHERE storage_key=?").get(stillUsed)?.found, undefined);
  const second = await runScheduledCleanup(database, storage.bucket, new Date(now.getTime() + 16 * 60_000));
  assert.equal(second.replacedMedia.deleted, 1);
  assert.equal(storage.keys.has(replaced), false);
});

test("Google recovery initiation throttles repeated starts with a keyed fixed window", async () => {
  const { database } = fixture();
  const contextKey = Symbol.for("__cloudflare-context__");
  const priorContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  const envKeys = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"] as const;
  const priorEnv = envKeys.map((key) => process.env[key]);
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://local.test/api/auth/google/callback";
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database } };
  try {
    for (let index = 0; index < 5; index++) {
      const response = await googleStart(new NextRequest("https://local.test/api/auth/google/start?purpose=recover", { headers: { "cf-connecting-ip": "198.51.100.1" } }));
      assert.equal(response.status, 307);
      assert.match(response.headers.get("location") ?? "", /accounts\.google\.com/);
    }
    const limited = await googleStart(new NextRequest("https://local.test/api/auth/google/start?purpose=recover", { headers: { "cf-connecting-ip": "198.51.100.1" } }));
    assert.equal(limited.status, 307);
    assert.match(limited.headers.get("location") ?? "", /google=rate-limited/);
    assert.ok(Number(limited.headers.get("Retry-After")) > 0);
    const independent = await googleStart(new NextRequest("https://local.test/api/auth/google/start?purpose=recover", { headers: { "cf-connecting-ip": "198.51.100.2" } }));
    assert.match(independent.headers.get("location") ?? "", /accounts\.google\.com/);
  } finally {
    if (priorContext === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = priorContext;
    envKeys.forEach((key, index) => { if (priorEnv[index] === undefined) delete process.env[key]; else process.env[key] = priorEnv[index]; });
  }
});

test("pending staged media is bounded by per-card object count and bytes", async () => {
  const { sqlite, database } = fixture();
  for (let index = 0; index < MAX_STAGED_MEDIA_COUNT; index++) await registerStagedMedia("card-a", `profiles/card-a/profile/${index}.png`, "profile", 0, database);
  await assert.rejects(registerStagedMedia("card-a", "profiles/card-a/profile/overflow.png", "profile", 1, database), StagedMediaCapacityError);
  sqlite.prepare("DELETE FROM staged_media WHERE card_id='card-a'").run();
  const perObject = MAX_STAGED_MEDIA_BYTES / 20;
  for (let index = 0; index < 20; index++) await registerStagedMedia("card-a", `profiles/card-a/profile/bytes-${index}.png`, "profile", perObject, database);
  await assert.rejects(registerStagedMedia("card-a", "profiles/card-a/profile/bytes-overflow.png", "profile", 1, database), StagedMediaCapacityError);
  assert.equal(sqlite.prepare("SELECT SUM(byte_size) AS total FROM staged_media WHERE card_id='card-a'").get()?.total, MAX_STAGED_MEDIA_BYTES);
});
