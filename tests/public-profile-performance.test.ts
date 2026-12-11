import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { NextRequest } from "next/server";
import { getProfileByCardId, getProfileById, getProfileBySlug } from "../src/lib/db/profiles.ts";
import { getProfileViewStats, recordProfileView } from "../src/lib/db/profile-views.ts";
import { loadPublicProfileMetadata, loadPublicProfilePage } from "../src/lib/public-profile-page.ts";
import { mediaUrlForKey } from "../src/lib/storage/r2.ts";
import { createDefaultSectionConfig } from "../src/types/profile-sections.ts";
import { GET as mediaGet } from "../src/app/api/media/[...key]/route.ts";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

const CARD = "card-perf";
const SLUG = "perf-owner";
const PROFILE_KEY = `profiles/${CARD}/profile/face.jpg`;
const GALLERY_KEY = `profiles/${CARD}/gallery/one.jpg`;

/**
 * A migrated SQLite database behind a D1-shaped wrapper that, like D1, answers each
 * call after a network delay. "Round trips" counts the waves of calls the code had
 * to wait on one after another; calls started while another is in flight share a wave.
 */
function fixture() {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  const stats = { calls: 0, roundTrips: 0, inFlight: 0 };
  async function call<T>(work: () => T, count = 1): Promise<T> {
    stats.calls += count;
    if (stats.inFlight === 0) stats.roundTrips += 1;
    stats.inFlight += 1;
    try { await new Promise((resolve) => setTimeout(resolve, 5)); return work(); } finally { stats.inFlight -= 1; }
  }
  const execute = (sql: string, values: SqlValue[]) => /^\s*SELECT/i.test(sql) ? { success: true, results: sqlite.prepare(sql).all(...values), meta: { changes: 0 } } : { success: true, results: [], meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } };
  const database = {
    prepare(sql: string) {
      let values: SqlValue[] = [];
      return {
        sql, get values() { return values; },
        bind(...next: SqlValue[]) { values = next; return this; },
        run() { return call(() => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } })); },
        first() { return call(() => sqlite.prepare(sql).get(...values) ?? null); },
        all() { return call(() => ({ results: sqlite.prepare(sql).all(...values) })); },
      };
    },
    batch(statements: Array<{ sql: string; values: SqlValue[] }>) {
      return call(() => { sqlite.exec("BEGIN"); try { const results = statements.map((statement) => execute(statement.sql, statement.values)); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } }, statements.length);
    },
  };
  const config = createDefaultSectionConfig();
  config.sections = config.sections.map((section) => ({ ...section, enabled: true }));
  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,public_slug,industry_id,status) VALUES (?,?,?,?,?)").run(CARD, "PERF", SLUG, "freelancer", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,profile_image_url,sections_config_json,receive_payments_enabled,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?)").run("profile-perf", CARD, SLUG, "Perf Owner", "Designer", "Studio", "freelancer", "light", mediaUrlForKey(PROFILE_KEY), JSON.stringify(config), "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  sqlite.prepare("INSERT INTO social_links (id,profile_id,platform,url,enabled) VALUES ('social-1','profile-perf','instagram','https://instagram.com/perf',1)").run();
  sqlite.prepare("INSERT INTO payment_methods (profile_id,method,storage_key,enabled,bank_name) VALUES ('profile-perf','bank-transfer',?,1,'BPI')").run(`profiles/${CARD}/payment-qr/bank.png`);
  sqlite.prepare("INSERT INTO payment_methods (profile_id,method,storage_key,enabled) VALUES ('profile-perf','maya',?,0)").run(`profiles/${CARD}/payment-qr/maya.png`);
  sqlite.prepare("INSERT INTO payment_methods (profile_id,method,storage_key,enabled) VALUES ('profile-perf','gcash',?,1)").run(`profiles/${CARD}/payment-qr/gcash.png`);
  sqlite.prepare("INSERT INTO gallery_albums (id,card_id,title,description,sort_order) VALUES ('album-1',?,'Work','',0)").run(CARD);
  sqlite.prepare("INSERT INTO gallery_photos (id,album_id,card_id,storage_key,caption,sort_order,width,height) VALUES ('photo-1','album-1',?,?,'',0,100,100)").run(CARD, GALLERY_KEY);
  const reset = () => { stats.calls = 0; stats.roundTrips = 0; };
  return { sqlite, stats, reset, database: database as unknown as D1Database };
}

async function withContext<T>(database: D1Database, run: () => Promise<T>): Promise<T> {
  const bucket = { async get(key: string) { return key === PROFILE_KEY || key === GALLERY_KEY ? { body: new Blob([new Uint8Array([1, 2, 3])]).stream(), httpEtag: `"${key.length}"`, httpMetadata: { contentType: "image/jpeg" } } : null; } };
  const contextKey = Symbol.for("__cloudflare-context__"); const oldContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  const oldSecret = process.env.PROFILE_VIEWS_HASH_SECRET;
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database, MEDIA_BUCKET: bucket } };
  process.env.PROFILE_VIEWS_HASH_SECRET = "s".repeat(40);
  try { return await run(); } finally {
    (globalThis as Record<PropertyKey, unknown>)[contextKey] = oldContext;
    if (oldSecret === undefined) delete process.env.PROFILE_VIEWS_HASH_SECRET; else process.env.PROFILE_VIEWS_HASH_SECRET = oldSecret;
  }
}

test("a profile read, payment methods included, is one D1 query", async () => {
  const { database, stats, reset } = fixture();
  for (const read of [() => getProfileBySlug(SLUG, database), () => getProfileByCardId(CARD, database), () => getProfileById("profile-perf", database)]) {
    reset();
    const profile = await read();
    assert.equal(stats.calls, 1);
    assert.deepEqual(profile?.receivePayments, {
      enabled: true,
      methods: [
        { method: "gcash", storageKey: `profiles/${CARD}/payment-qr/gcash.png`, imageUrl: mediaUrlForKey(`profiles/${CARD}/payment-qr/gcash.png`), enabled: true },
        { method: "maya", storageKey: `profiles/${CARD}/payment-qr/maya.png`, imageUrl: mediaUrlForKey(`profiles/${CARD}/payment-qr/maya.png`), enabled: false },
        { method: "bank-transfer", storageKey: `profiles/${CARD}/payment-qr/bank.png`, imageUrl: mediaUrlForKey(`profiles/${CARD}/payment-qr/bank.png`), enabled: true, bankName: "BPI" },
      ],
    });
  }
  assert.equal(await getProfileBySlug("missing", database), null);
});

test("a profile with no payment methods reads as receiving none", async () => {
  const { database, sqlite } = fixture();
  sqlite.exec("DELETE FROM payment_methods; UPDATE public_profiles SET receive_payments_enabled = 0");
  assert.deepEqual((await getProfileBySlug(SLUG, database))?.receivePayments, { enabled: false, methods: [] });
});

test("the public card page waits on two D1 round trips for its data, plus one for the view count", async () => {
  const { database, stats, reset } = fixture();
  await withContext(database, async () => {
    reset();
    assert.equal((await loadPublicProfileMetadata(SLUG))?.name, "Perf Owner");
    assert.equal(stats.roundTrips, 1, "profile and card are read together");
    reset();
    const loaded = await loadPublicProfilePage(SLUG, { includeGallery: true });
    assert.equal(stats.roundTrips, 2, "profile+card, then socials, projects, gallery and reviews together");
    assert.equal(loaded?.profile.socials?.length, 1);
    assert.equal(loaded?.profile.galleryPreview?.length, 1);
    assert.deepEqual(loaded?.profile.receivePayments?.methods.map((method) => method.method), ["gcash", "bank-transfer"]);
    reset();
    const counted = await recordProfileView(CARD, { networkAddress: "203.0.113.5" });
    assert.equal(stats.roundTrips, 1, "counting the view and reading the total share one batch");
    assert.deepEqual(counted, { totalViews: 1, showProfileViews: true });
    assert.deepEqual(await recordProfileView(CARD, { networkAddress: "203.0.113.5" }), { totalViews: 1, showProfileViews: true }, "same visitor, same day");
    assert.deepEqual(await getProfileViewStats(CARD), { totalViews: 1, showProfileViews: true });
  });
});

test("a card that is not active or not linked to the profile stays unavailable", async () => {
  const { database, sqlite } = fixture();
  await withContext(database, async () => {
    sqlite.exec(`UPDATE nfc_cards SET status = 'revoked' WHERE id = '${CARD}'`);
    assert.equal(await loadPublicProfilePage(SLUG), null);
    assert.equal(await loadPublicProfileMetadata(SLUG), null);
    assert.equal(await recordProfileView(CARD, { networkAddress: "203.0.113.5" }), null);
    sqlite.exec(`UPDATE nfc_cards SET status = 'active' WHERE id = '${CARD}'`);
    sqlite.exec(`UPDATE nfc_cards SET public_slug = 'other' WHERE id = '${CARD}'`);
    assert.equal(await loadPublicProfilePage(SLUG), null);
  });
});

test("an image request checks access in one D1 round trip before reading R2", async () => {
  const { database, stats, reset, sqlite } = fixture();
  await withContext(database, async () => {
    const get = (key: string) => mediaGet(new NextRequest(`https://local.test/api/media/${key}`), { params: Promise.resolve({ key: key.split("/") }) });
    for (const key of [PROFILE_KEY, GALLERY_KEY]) {
      reset();
      const response = await get(key);
      assert.equal(response.status, 200);
      assert.equal(stats.roundTrips, 1, key);
    }
    assert.equal((await get(`profiles/${CARD}/profile/old.jpg`)).status, 404, "only the current profile photo is served");
    const hidden = JSON.stringify({ ...createDefaultSectionConfig(), sections: createDefaultSectionConfig().sections.map((section) => section.id === "gallery" ? { ...section, enabled: false } : section) });
    sqlite.prepare("UPDATE public_profiles SET sections_config_json = ?").run(hidden);
    assert.equal((await get(GALLERY_KEY)).status, 404, "a hidden Gallery is not served to visitors");
    sqlite.exec(`UPDATE nfc_cards SET status = 'revoked' WHERE id = '${CARD}'`);
    assert.equal((await get(PROFILE_KEY)).status, 404, "an inactive card serves no media");
  });
});

test("the card page shares one cached profile and card read between metadata and the page", () => {
  const loader = readFileSync(new URL("../src/lib/public-profile-page.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(loader, /import \{ cache \} from "react"/);
  assert.match(loader, /const loadActiveProfileAndCard = cache\(async \(slug: string\) => \{\s*const \[profile, card\] = await Promise\.all\(/);
  assert.match(page, /const profile = await loadPublicProfileMetadata\(slug\)/);
  assert.doesNotMatch(page, /getProfileBySlug|getCardBySlug/);
});
