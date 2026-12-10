import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { registerStagedPaymentMedia } from "../src/lib/db/portfolio.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { parseMediaKey } from "../src/lib/storage/r2.ts";
import { PAYMENT_QR_MAX_PIXELS } from "../src/lib/validation/payment-qr-image.ts";
import { isPaymentQrKeyOwnedBy, isPaymentQrPubliclyEnabled } from "../src/lib/payment-qr-access.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { POST as uploadPost, DELETE as uploadDelete } from "../src/app/api/upload/route.ts";
import { GET as mediaGet } from "../src/app/api/media/[...key]/route.ts";
import { PUT as ownerProfilePut } from "../src/app/api/owner/profile/route.ts";
import { NextRequest } from "next/server";
import { prepareOwnerSession } from "../src/lib/auth/owner-session-token.ts";
import jpegJs from "jpeg-js";
import { PNG } from "pngjs";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

function fixture() {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  const migrations = readdirSync(new URL("../migrations/", import.meta.url)).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const file of migrations) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  sqlite.prepare("INSERT INTO nfc_cards (id, card_code, industry_id, status) VALUES (?,?,?,?)").run("card-a", "CARD-A", "barbershop", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run("profile-a", "card-a", "owner-a", "Owner A", "Maker", "Studio", "barbershop", "light", "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  sqlite.prepare("INSERT INTO nfc_cards (id, card_code, industry_id, status) VALUES (?,?,?,?)").run("card-b", "CARD-B", "barbershop", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run("profile-b", "card-b", "owner-b", "Owner B", "Maker", "Studio", "barbershop", "light", "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  sqlite.prepare("INSERT INTO owner_credentials (id,card_id,credential_hash,claimed_at) VALUES (?,?,?,?)").run("credential-a", "card-a", "hash-a", "2020-01-01T00:00:00.000Z");
  sqlite.prepare("INSERT INTO owner_credentials (id,card_id,credential_hash,claimed_at) VALUES (?,?,?,?)").run("credential-b", "card-b", "hash-b", "2020-01-01T00:00:00.000Z");
  const database = {
    prepare(sql: string) { let values: unknown[] = []; return { bind(...next: unknown[]) { values = next; return this; }, run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; }, first() { return sqlite.prepare(sql).get(...values as SqlValue[]) ?? null; }, all() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) }; } }; },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) { sqlite.exec("BEGIN"); try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } },
  };
  return { sqlite, database: database as unknown as D1Database };
}

function input(receivePayments?: unknown, name = "Owner A") {
  return profileFieldsSchema.parse({ name, title: "Maker", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: name === "Owner A" ? "a@example.com" : "b@example.com" }, ...(receivePayments === undefined ? {} : { receivePayments }) });
}
const keyA = "profiles/card-a/payment-qr/qr-a.png";
const keyB = "profiles/card-a/payment-qr/qr-b.jpg";
const keyOwnerB = "profiles/card-b/payment-qr/qr-b.png";

test("independent owner sessions stage, persist, and publicly serialize only their own payment QR", async () => {
  const { database } = fixture();
  const [beforeA, beforeB] = await Promise.all([getProfileByCardId("card-a", database), getProfileByCardId("card-b", database)]);
  await registerStagedPaymentMedia("card-a", keyA, database);
  await registerStagedPaymentMedia("card-b", keyOwnerB, database);
  const [savedA, savedB] = await Promise.all([
    saveOwnerProfile("card-a", input({ enabled: true, methods: [{ method: "gcash", storageKey: keyA, imageUrl: "/api/media/" + keyA, enabled: true }] }), [], "session-owner-a", database, { expectedUpdatedAt: beforeA!.updatedAt }),
    saveOwnerProfile("card-b", input({ enabled: true, methods: [{ method: "maya", storageKey: keyOwnerB, imageUrl: "/api/media/" + keyOwnerB, enabled: true }] }, "Owner B"), [], "session-owner-b", database, { expectedUpdatedAt: beforeB!.updatedAt }),
  ]);
  assert.equal(savedA.profile.receivePayments?.methods[0]?.storageKey, keyA);
  assert.equal(savedB.profile.receivePayments?.methods[0]?.storageKey, keyOwnerB);
  assert.equal(isPaymentQrKeyOwnedBy(keyA, "card-b"), false);
  assert.equal(isPaymentQrKeyOwnedBy(keyOwnerB, "card-a"), false);
  const publicA = serializeLivePublicProfile({ profile: savedA.profile, socialLinks: [], portfolio: [] }).profile;
  const publicB = serializeLivePublicProfile({ profile: savedB.profile, socialLinks: [], portfolio: [] }).profile;
  assert.deepEqual(publicA.receivePayments.methods.map((method) => method.imageUrl), ["/api/media/" + keyA]);
  assert.deepEqual(publicB.receivePayments.methods.map((method) => method.imageUrl), ["/api/media/" + keyOwnerB]);
});

test("authenticated upload route stages separate owners' actual QR image bytes", async () => {
  const { sqlite, database } = fixture();
  const media = new Map<string, { bytes: ArrayBuffer; type: string }>();
  const bucket = {
    async put(key: string, bytes: ArrayBuffer, options: { httpMetadata: { contentType: string } }) { media.set(key, { bytes, type: options.httpMetadata.contentType }); },
    async delete(key: string) { media.delete(key); },
    async get(key: string) { const item = media.get(key); return item ? { arrayBuffer: async () => item.bytes, httpMetadata: { contentType: item.type } } : null; },
  };
  const contextKey = Symbol.for("__cloudflare-context__");
  const priorContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database, MEDIA_BUCKET: bucket } };
  const sessions = await Promise.all([prepareOwnerSession("card-a"), prepareOwnerSession("card-b")]);
  for (const session of sessions) sqlite.prepare("INSERT INTO owner_sessions (id,card_id,token_hash,expires_at) VALUES (?,?,?,?)").run(session.session.sessionId, session.session.cardId, session.tokenHash, session.session.expiresAt);
  const qrBytes = readFileSync(new URL("./fixtures/payment-qr.png", import.meta.url));
  const uploaded: Array<{ key: string; sessionId: string; cardId: string }> = [];
  try {
    for (let index = 0; index < sessions.length; index++) {
      const session = sessions[index]!;
      const form = new FormData();
      form.set("kind", "payment-qr");
      form.set("file", new File([qrBytes], "QR.PNG", { type: "application/octet-stream" }));
      const response = await uploadPost(new NextRequest("https://local.test/api/upload", { method: "POST", headers: { origin: "https://local.test", cookie: `tapbayan_owner_session=${session.token}` }, body: form }));
      assert.equal(response.status, 200);
      const body = await response.json() as { storageKey: string; imageUrl: string };
      assert.equal(parseMediaKey(body.storageKey)?.cardId, session.session.cardId);
      assert.equal(media.get(body.storageKey)?.type, "image/png");
      uploaded.push({ key: body.storageKey, sessionId: session.session.sessionId, cardId: session.session.cardId });
    }
    assert.equal(uploaded.length, 2);
    assert.notEqual(uploaded[0]!.cardId, uploaded[1]!.cardId);
    const deniedPrivateRead = await mediaGet(new NextRequest("https://local.test/api/media/" + uploaded[0]!.key, { headers: { cookie: `tapbayan_owner_session=${sessions[1]!.token}` } }), { params: Promise.resolve({ key: uploaded[0]!.key.split("/") }) });
    assert.equal(deniedPrivateRead.status, 404);
    const [aProfile, bProfile] = await Promise.all([getProfileByCardId("card-a", database), getProfileByCardId("card-b", database)]);
    for (const item of uploaded) {
      const profile = item.cardId === "card-a" ? aProfile : bProfile;
      const owner = sessions.find((candidate) => candidate.session.cardId === item.cardId)!;
      if (item.cardId === "card-a") {
        const stagedProfile = input({ enabled: true, methods: [{ method: "gcash", storageKey: item.key, imageUrl: "/api/media/" + item.key, enabled: true }] });
        const failedRequest = new NextRequest("https://local.test/api/owner/profile", { method: "PUT", headers: { origin: "https://local.test", cookie: `tapbayan_owner_session=${owner.token}`, "content-type": "application/json" }, body: JSON.stringify({ cardId: item.cardId, profile: stagedProfile, socialLinks: [] }) });
        const actualBatch = database.batch.bind(database);
        Object.defineProperty(database, "batch", { configurable: true, value: async () => { throw new Error("simulated save interruption"); } });
        try { assert.equal((await ownerProfilePut(failedRequest)).status, 500); }
        finally { Object.defineProperty(database, "batch", { configurable: true, value: actualBatch }); }
        assert.equal(sqlite.prepare("SELECT 1 AS found FROM staged_payment_media WHERE storage_key=? AND card_id=?").get(item.key, item.cardId)?.found, 1);
        assert.equal(media.has(item.key), true);
      }
      const paymentProfile = input({ enabled: true, methods: [{ method: item.cardId === "card-a" ? "gcash" : "maya", storageKey: item.key, imageUrl: "/api/media/" + item.key, enabled: true }] }, item.cardId === "card-a" ? "Owner A" : "Owner B");
      const saveRequest = new NextRequest("https://local.test/api/owner/profile", { method: "PUT", headers: { origin: "https://local.test", cookie: `tapbayan_owner_session=${owner.token}`, "content-type": "application/json" }, body: JSON.stringify({ cardId: item.cardId, profile: paymentProfile, socialLinks: [] }) });
      const saveResponse = await ownerProfilePut(saveRequest);
      assert.equal(saveResponse.status, 200);
      const persisted = await getProfileByCardId(item.cardId, database);
      assert.equal(persisted?.receivePayments?.methods[0]?.storageKey, item.key);
      assert.equal(profile?.cardId, item.cardId);
    }
    const crossOwnerDelete = await uploadDelete(new NextRequest("https://local.test/api/upload", { method: "DELETE", headers: { origin: "https://local.test", cookie: `tapbayan_owner_session=${sessions[1]!.token}`, "content-type": "application/json" }, body: JSON.stringify({ storageKey: uploaded[0]!.key }) }));
    assert.equal(crossOwnerDelete.status, 400);
    assert.equal(media.has(uploaded[0]!.key), true);
  } finally {
    if (priorContext === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = priorContext;
  }
});

test("failed profile save keeps staged QR reference, while an empty payment config does not block unrelated edits", async () => {
  const { sqlite, database } = fixture();
  const before = await getProfileByCardId("card-a", database);
  await registerStagedPaymentMedia("card-a", keyA, database);
  const failingDatabase = Object.assign(Object.create(database) as D1Database, { async batch() { throw new Error("simulated D1 failure"); } });
  await assert.rejects(saveOwnerProfile("card-a", input({ enabled: true, methods: [{ method: "gcash", storageKey: keyA, imageUrl: "/api/media/" + keyA, enabled: true }] }), [], "session-owner-a", failingDatabase));
  assert.equal(sqlite.prepare("SELECT 1 AS found FROM staged_payment_media WHERE storage_key=? AND card_id=?").get(keyA, "card-a")?.found, 1);
  const edited = await saveOwnerProfile("card-a", input(undefined, "Owner A Edited"), [], "session-owner-a", database, { expectedUpdatedAt: before!.updatedAt });
  assert.equal(edited.profile.name, "Owner A Edited");
  assert.equal(edited.profile.receivePayments?.enabled, false);
});

test("successfully removed profile, cover, and business-logo images are returned for post-commit cleanup", async () => {
  const { sqlite, database } = fixture();
  const keys = ["profiles/card-a/profile/old.png", "profiles/card-a/cover/old.webp", "profiles/card-a/business-logo/old.jpg"];
  sqlite.prepare("UPDATE public_profiles SET profile_image_url=?, cover_image_url=?, business_logo_url=? WHERE card_id='card-a'").run(`/api/media/${keys[0]}`, `/api/media/${keys[1]}`, `/api/media/${keys[2]}`);
  const before = await getProfileByCardId("card-a", database);
  const saved = await saveOwnerProfile("card-a", profileFieldsSchema.parse({ ...input(), profileImageUrl: null, coverImageUrl: null, businessLogoUrl: null }), [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt });
  assert.deepEqual(saved.removedMediaKeys.sort(), keys.sort());
});

test("migration defaults existing profiles off and accepts an empty saved configuration", async () => {
  const { sqlite, database } = fixture();
  const before = await getProfileByCardId("card-a", database);
  assert.equal(before?.receivePayments?.enabled, false);
  assert.deepEqual(before?.receivePayments?.methods, []);
  const saved = await saveOwnerProfile("card-a", input({ enabled: false, methods: [] }), [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt });
  assert.equal(saved.profile.receivePayments?.enabled, false);
  assert.deepEqual(saved.profile.receivePayments?.methods, []);
  assert.equal(sqlite.prepare("SELECT receive_payments_enabled FROM public_profiles WHERE card_id=?").get("card-a")?.receive_payments_enabled, 0);
});

test("payment method upload reference commits, replacement and removal retain safe cleanup lists", async () => {
  const { database } = fixture();
  let before = await getProfileByCardId("card-a", database);
  await registerStagedPaymentMedia("card-a", keyA, database);
  let saved = await saveOwnerProfile("card-a", input({ enabled: true, methods: [{ method: "gcash", storageKey: keyA, imageUrl: "/api/media/profiles/card-a/payment-qr/qr-a.png", enabled: true }] }), [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt });
  assert.equal(saved.profile.receivePayments?.methods[0]?.storageKey, keyA);
  assert.equal(saved.profile.receivePayments?.enabled, true);
  assert.equal(saved.removedMediaKeys.includes(keyA), false);

  before = await getProfileByCardId("card-a", database);
  await registerStagedPaymentMedia("card-a", keyB, database);
  saved = await saveOwnerProfile("card-a", input({ enabled: false, methods: [{ method: "gcash", storageKey: keyB, imageUrl: "/api/media/profiles/card-a/payment-qr/qr-b.jpg", enabled: false }] }), [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt });
  assert.equal(saved.profile.receivePayments?.enabled, false);
  assert.equal(saved.removedMediaKeys.includes(keyA), true);
  assert.equal(saved.removedMediaKeys.includes(keyB), false);

  before = await getProfileByCardId("card-a", database);
  saved = await saveOwnerProfile("card-a", input({ enabled: true, methods: [] }), [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt });
  assert.equal(saved.profile.receivePayments?.methods.length, 0);
  assert.equal(saved.removedMediaKeys.includes(keyB), true);
});

test("owner upload reservations throttle bursts independently and serialize concurrent uploads", async () => {
  const { sqlite, database } = fixture();
  const media = new Map<string, ArrayBuffer>();
  const bucket = { async put(key: string, bytes: ArrayBuffer) { media.set(key, bytes); }, async delete(key: string) { media.delete(key); }, async get(key: string) { return media.has(key) ? {} : null; } };
  const contextKey = Symbol.for("__cloudflare-context__");
  const priorContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database, MEDIA_BUCKET: bucket } };
  const sessions = await Promise.all([prepareOwnerSession("card-a"), prepareOwnerSession("card-b")]);
  for (const session of sessions) sqlite.prepare("INSERT INTO owner_sessions (id,card_id,token_hash,expires_at) VALUES (?,?,?,?)").run(session.session.sessionId, session.session.cardId, session.tokenHash, session.session.expiresAt);
  const pdf = new Uint8Array(new TextEncoder().encode("%PDF-1.4\nfixture\n%%EOF"));
  const requestFor = (sessionIndex: number, bytes = pdf) => {
    const form = new FormData(); form.set("kind", "resume"); form.set("file", new File([bytes], "resume.pdf", { type: "application/pdf" }));
    return new NextRequest("https://local.test/api/upload", { method: "POST", headers: { origin: "https://local.test", cookie: `tapbayan_owner_session=${sessions[sessionIndex]!.token}` }, body: form });
  };
  try {
    assert.equal((await uploadPost(requestFor(0, new Uint8Array([1, 2, 3])))).status, 400);
    const ownerABurst = await Promise.all(Array.from({ length: 29 }, () => uploadPost(requestFor(0))));
    assert.equal(ownerABurst.filter((response) => response.status === 200).length, 29);
    const limited = await uploadPost(requestFor(0));
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("Retry-After")) > 0);
    assert.equal((await uploadPost(requestFor(1))).status, 200);
    const counts = sqlite.prepare("SELECT card_id, request_count, stored_count, reserved_count FROM owner_upload_rate_limits ORDER BY card_id").all();
    assert.deepEqual(counts.map((row) => [row.card_id, row.request_count, row.stored_count, row.reserved_count]), [["card-a", 30, 29, 0], ["card-b", 1, 1, 0]]);
  } finally {
    if (priorContext === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = priorContext;
  }
});

test("failed payment save rolls back master and method state", async () => {
  const { sqlite, database } = fixture();
  const before = await getProfileByCardId("card-a", database);
  await assert.rejects(saveOwnerProfile("card-a", input({ enabled: true, methods: [{ method: "maya", storageKey: keyA, imageUrl: "/api/media/profiles/card-a/payment-qr/qr-a.png", enabled: true }] }), [], "owner-session", database, { expectedUpdatedAt: before!.updatedAt }));
  const row = sqlite.prepare("SELECT receive_payments_enabled FROM public_profiles WHERE card_id=?").get("card-a");
  assert.equal(row?.receive_payments_enabled, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM payment_methods").get()?.n, 0);
});

test("payment media keys require the QR media type and the profile card identifier", () => {
  const parsed = parseMediaKey(keyA);
  assert.deepEqual(parsed, { cardId: "card-a", kind: "payment-qr" });
  assert.equal(parseMediaKey("profiles/card-b/payment-qr/qr-a.png")?.cardId === "card-a", false);
  assert.equal(isPaymentQrKeyOwnedBy(keyA, "card-a"), true);
  assert.equal(isPaymentQrKeyOwnedBy(keyA, "card-b"), false);
  assert.equal(isPaymentQrKeyOwnedBy("profiles/card-a/profile/avatar.png", "card-a"), false);
  assert.ok(PAYMENT_QR_MAX_PIXELS <= 4_000_000);
});

test("public delivery is denied when master or method visibility is off", () => {
  const enabled = { enabled: true, methods: [{ method: "gcash" as const, storageKey: keyA, imageUrl: "/api/media/" + keyA, enabled: true }] };
  assert.equal(isPaymentQrPubliclyEnabled(enabled, keyA), true);
  assert.equal(isPaymentQrPubliclyEnabled({ ...enabled, enabled: false }, keyA), false);
  assert.equal(isPaymentQrPubliclyEnabled({ ...enabled, methods: [{ ...enabled.methods[0]!, enabled: false }] }, keyA), false);
  assert.equal(isPaymentQrPubliclyEnabled(enabled, keyB), false);
});

// A phone-sized screenshot that a QR decoder cannot read, like many real GCash/Maya/bank screenshots.
function undecodableScreenshot(format: "png" | "jpeg", width = 390, height = 844): Uint8Array {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 4;
    data[offset] = (x * 5) & 255; data[offset + 1] = (y * 3) & 255; data[offset + 2] = 180; data[offset + 3] = 255;
  }
  if (format === "jpeg") return new Uint8Array(jpegJs.encode({ data, width, height }, 90).data);
  const png = new PNG({ width, height }); png.data.set(data);
  return new Uint8Array(PNG.sync.write(png));
}

test("PNG and JPEG screenshots without a decodable QR upload to R2, save to D1, persist on reload, and can be replaced and removed", async () => {
  const { sqlite, database } = fixture();
  const media = new Map<string, { bytes: ArrayBuffer; type: string }>();
  const bucket = {
    async put(key: string, bytes: ArrayBuffer, options: { httpMetadata: { contentType: string } }) { media.set(key, { bytes, type: options.httpMetadata.contentType }); },
    async delete(key: string) { media.delete(key); },
    async get(key: string) { const item = media.get(key); return item ? { arrayBuffer: async () => item.bytes, httpMetadata: { contentType: item.type } } : null; },
  };
  const contextKey = Symbol.for("__cloudflare-context__");
  const priorContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database, MEDIA_BUCKET: bucket } };
  const owner = await prepareOwnerSession("card-a");
  sqlite.prepare("INSERT INTO owner_sessions (id,card_id,token_hash,expires_at) VALUES (?,?,?,?)").run(owner.session.sessionId, owner.session.cardId, owner.tokenHash, owner.session.expiresAt);
  const cookie = `tapbayan_owner_session=${owner.token}`;
  const upload = (bytes: Uint8Array, name: string, type: string, headers: Record<string, string> = { origin: "https://local.test", cookie }) => {
    const form = new FormData();
    form.set("kind", "payment-qr");
    form.set("file", new File([bytes as Uint8Array<ArrayBuffer>], name, { type }));
    return uploadPost(new NextRequest("https://local.test/api/upload", { method: "POST", headers, body: form }));
  };
  const save = async (receivePayments: unknown) => {
    const before = await getProfileByCardId("card-a", database);
    return ownerProfilePut(new NextRequest("https://local.test/api/owner/profile", { method: "PUT", headers: { origin: "https://local.test", cookie, "content-type": "application/json" }, body: JSON.stringify({ cardId: "card-a", expectedUpdatedAt: before!.updatedAt, profile: input(receivePayments), socialLinks: [] }) }));
  };
  try {
    // Owner authorization is still required.
    const anonymous = await upload(undecodableScreenshot("png"), "qr.png", "image/png", { origin: "https://local.test" });
    assert.ok(anonymous.status === 401 || anonymous.status === 403, `anonymous upload must be rejected, got ${anonymous.status}`);
    assert.equal(media.size, 0);
    // Non-image content is still rejected by signature.
    const notImage = await upload(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"), "qr.png", "image/png");
    assert.equal(notImage.status, 400);
    assert.equal(media.size, 0);

    // Upload: an Android-style PNG screenshot with no decodable QR is accepted and stored in R2.
    const pngResponse = await upload(undecodableScreenshot("png"), "Screenshot_20261211.png", "image/png");
    assert.equal(pngResponse.status, 200, JSON.stringify(await pngResponse.clone().json()));
    const pngBody = await pngResponse.json() as { storageKey: string; imageUrl: string };
    assert.equal(parseMediaKey(pngBody.storageKey)?.kind, "payment-qr");
    assert.equal(pngBody.imageUrl, "/api/media/" + pngBody.storageKey);
    assert.ok(media.has(pngBody.storageKey));
    assert.ok(["image/png", "image/jpeg"].includes(media.get(pngBody.storageKey)!.type));

    const firstSave = await save({ enabled: true, methods: [{ method: "gcash", storageKey: pngBody.storageKey, imageUrl: pngBody.imageUrl, enabled: true }] });
    assert.equal(firstSave.status, 200, JSON.stringify(await firstSave.clone().json()));
    // "Refresh": re-read the profile from D1.
    let reloaded = await getProfileByCardId("card-a", database);
    assert.equal(reloaded?.receivePayments?.enabled, true);
    assert.deepEqual(reloaded?.receivePayments?.methods.map((method) => [method.method, method.storageKey, method.imageUrl]), [["gcash", pngBody.storageKey, pngBody.imageUrl]]);
    assert.equal(sqlite.prepare("SELECT 1 AS found FROM staged_payment_media WHERE storage_key=?").get(pngBody.storageKey), undefined);

    // Replace: an iPhone-style JPEG with no decodable QR replaces the saved PNG.
    const jpegResponse = await upload(undecodableScreenshot("jpeg"), "IMG_0042.JPG", "image/jpeg");
    assert.equal(jpegResponse.status, 200, JSON.stringify(await jpegResponse.clone().json()));
    const jpegBody = await jpegResponse.json() as { storageKey: string; imageUrl: string };
    assert.ok(media.has(jpegBody.storageKey));
    const replaceSave = await save({ enabled: true, methods: [{ method: "gcash", storageKey: jpegBody.storageKey, imageUrl: jpegBody.imageUrl, enabled: true }] });
    assert.equal(replaceSave.status, 200, JSON.stringify(await replaceSave.clone().json()));
    reloaded = await getProfileByCardId("card-a", database);
    assert.deepEqual(reloaded?.receivePayments?.methods.map((method) => method.storageKey), [jpegBody.storageKey]);

    // Saving again without changes keeps the reference.
    const unchangedSave = await save({ enabled: true, methods: [{ method: "gcash", storageKey: jpegBody.storageKey, imageUrl: jpegBody.imageUrl, enabled: true }] });
    assert.equal(unchangedSave.status, 200, JSON.stringify(await unchangedSave.clone().json()));
    assert.deepEqual((await getProfileByCardId("card-a", database))?.receivePayments?.methods.map((method) => method.storageKey), [jpegBody.storageKey]);

    // Remove: saving with no methods clears the D1 reference and survives reload.
    const removeSave = await save({ enabled: false, methods: [] });
    assert.equal(removeSave.status, 200, JSON.stringify(await removeSave.clone().json()));
    reloaded = await getProfileByCardId("card-a", database);
    assert.equal(reloaded?.receivePayments?.methods.length ?? 0, 0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM payment_methods").get()?.n, 0);
  } finally {
    if (priorContext === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = priorContext;
  }
});

test("owner save, public delivery, and staged media routes enforce payment QR visibility", () => {
  const saveRoute = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  const mediaRoute = readFileSync(new URL("../src/app/api/media/[...key]/route.ts", import.meta.url), "utf8");
  const uploadRoute = readFileSync(new URL("../src/app/api/upload/route.ts", import.meta.url), "utf8");
  assert.match(saveRoute, /media\.cardId !== session\.cardId \|\| media\.kind !== "payment-qr"/);
  assert.match(saveRoute, /hasStagedPaymentMedia\(method\.storageKey, session\.cardId\)/);
  assert.match(mediaRoute, /isPaymentQrPubliclyEnabled\(profile\.receivePayments, storageKey\)/);
  assert.match(mediaRoute, /isPaymentQrPubliclyEnabled\(profile\.receivePayments, storageKey\)/);
  assert.match(mediaRoute, /no-store, max-age=0/);
  assert.match(mediaRoute, /requireOwnerRequest\(_request, profile\.cardId\)/);
  assert.match(uploadRoute, /kind === "payment-qr"/);
  assert.match(uploadRoute, /hasStagedPaymentMedia\(storageKey, session\.cardId\)/);
});
