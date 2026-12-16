import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { christmasModeSchema, readStoredChristmasMode, toPublicChristmasMode } from "../src/lib/validation/christmas.ts";
import { isPaymentQrShownForChristmas } from "../src/lib/payment-qr-access.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { createDefaultChristmasMode, DEFAULT_CHRISTMAS_GREETING, formatChristmasAccountNumber, normalizeChristmasAccountNumber } from "../src/types/christmas.ts";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };
const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

function fixture() {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  const migrations = readdirSync(new URL("../migrations/", import.meta.url)).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const file of migrations) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  sqlite.prepare("INSERT INTO nfc_cards (id, card_code, industry_id, status) VALUES (?,?,?,?)").run("card-a", "CARD-A", "barbershop", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run("profile-a", "card-a", "owner-a", "Owner A", "Maker", "Studio", "barbershop", "light", "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  const database = {
    prepare(sql: string) { let values: unknown[] = []; return { bind(...next: unknown[]) { values = next; return this; }, run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; }, first() { return sqlite.prepare(sql).get(...values as SqlValue[]) ?? null; }, all() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) }; } }; },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) { sqlite.exec("BEGIN"); try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } },
  };
  return { sqlite, database: database as unknown as D1Database };
}

function input(extra: Record<string, unknown> = {}) {
  return profileFieldsSchema.parse({ name: "Owner A", title: "Maker", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "a@example.com" }, ...extra });
}

const christmas = {
  enabled: true,
  greeting: "  Merry Christmas po!  ",
  displayName: "Ana",
  message: "Salamat po, Ninong!\r\nHappy holidays.",
  showQr: true,
  accounts: [
    { id: "gift-gcash", type: "gcash", accountName: "Ana R.", accountNumber: "+63 917-123-4567", bankName: "ignored" },
    { id: "gift-bank", type: "bank", accountName: "", accountNumber: "1234 5678 9012", bankName: "BPI" },
  ],
};

test("Christmas mode schema normalizes numbers and text", () => {
  const parsed = christmasModeSchema.parse(christmas);
  assert.equal(parsed.greeting, "Merry Christmas po!");
  assert.equal(parsed.message, "Salamat po, Ninong!\nHappy holidays.");
  assert.equal(parsed.accounts[0]?.accountNumber, "09171234567");
  assert.equal(parsed.accounts[0]?.bankName, "");
  assert.equal(parsed.accounts[1]?.accountNumber, "123456789012");
  assert.equal(normalizeChristmasAccountNumber("maya", "9171234567"), "09171234567");
  assert.equal(formatChristmasAccountNumber("gcash", "09171234567"), "0917 123 4567");
  assert.equal(formatChristmasAccountNumber("bank", "123456789012"), "1234 5678 9012");
});

test("Christmas mode schema rejects unsafe or incomplete input", () => {
  const withAccount = (account: Record<string, unknown>) => ({ ...christmas, accounts: [{ id: "gift-x", type: "gcash", accountName: "", accountNumber: "09171234567", bankName: "", ...account }] });
  assert.equal(christmasModeSchema.safeParse(withAccount({ accountNumber: "12345" })).success, false);
  assert.equal(christmasModeSchema.safeParse(withAccount({ accountNumber: "0917abc4567" })).success, false);
  assert.equal(christmasModeSchema.safeParse(withAccount({ type: "bank", accountNumber: "1234567890", bankName: "" })).success, false);
  assert.equal(christmasModeSchema.safeParse(withAccount({ type: "paypal" })).success, false);
  assert.equal(christmasModeSchema.safeParse(withAccount({ id: "<script>" })).success, false);
  assert.equal(christmasModeSchema.safeParse({ ...christmas, greeting: "Hello\nthere" }).success, false);
  assert.equal(christmasModeSchema.safeParse({ ...christmas, message: "x".repeat(601) }).success, false);
  assert.equal(christmasModeSchema.safeParse({ ...christmas, message: "bad\u0007bell" }).success, false);
  assert.equal(christmasModeSchema.safeParse({ ...christmas, extra: true }).success, false);
  const five = Array.from({ length: 5 }, (_, index) => ({ id: `gift-${index}`, type: "gcash", accountName: "", accountNumber: "09171234567", bankName: "" }));
  assert.equal(christmasModeSchema.safeParse({ ...christmas, accounts: five }).success, false);
  const duplicate = [christmas.accounts[0], { ...christmas.accounts[0] }];
  assert.equal(christmasModeSchema.safeParse({ ...christmas, accounts: duplicate }).success, false);
});

test("stored Christmas mode falls back to off when missing or invalid", () => {
  assert.deepEqual(readStoredChristmasMode(null), createDefaultChristmasMode());
  assert.deepEqual(readStoredChristmasMode("not json"), createDefaultChristmasMode());
  assert.deepEqual(readStoredChristmasMode(JSON.stringify({ enabled: "yes" })), createDefaultChristmasMode());
  assert.equal(readStoredChristmasMode(JSON.stringify(christmasModeSchema.parse(christmas))).enabled, true);
});

test("Christmas mode saves, survives saves without it, and reaches the public page only when on", async () => {
  const { database } = fixture();
  const before = await getProfileByCardId("card-a", database);
  assert.equal(before?.christmas?.enabled, false);
  const saved = await saveOwnerProfile("card-a", input({ christmas }), [], "session-a", database, { expectedUpdatedAt: before!.updatedAt });
  assert.equal(saved.profile.christmas?.enabled, true);
  assert.equal(saved.profile.christmas?.accounts[0]?.accountNumber, "09171234567");

  const again = await saveOwnerProfile("card-a", input(), [], "session-a", database, { expectedUpdatedAt: saved.profile.updatedAt });
  assert.equal(again.profile.christmas?.enabled, true, "a save without Christmas fields keeps the stored value");

  const off = await saveOwnerProfile("card-a", input({ christmas: { ...christmas, enabled: false } }), [], "session-a", database, { expectedUpdatedAt: again.profile.updatedAt });
  assert.equal(off.profile.christmas?.enabled, false);
  assert.equal(off.profile.christmas?.accounts.length, 2, "turning it off keeps the owner's draft");

  const live = serializeLivePublicProfile({ profile: saved.profile, socialLinks: [], portfolio: [] }).profile as Record<string, unknown>;
  assert.equal("christmas" in live, false, "the owner-only Christmas settings never go into the live public profile JSON");
});

test("public Christmas welcome shows copy values and only enabled QR codes", () => {
  const qrKey = "profiles/card-a/payment-qr/qr-a.png";
  const offKey = "profiles/card-a/payment-qr/qr-b.png";
  const methods = [
    { method: "gcash" as const, storageKey: qrKey, imageUrl: "/api/media/" + qrKey, enabled: true },
    { method: "maya" as const, storageKey: offKey, imageUrl: "/api/media/" + offKey, enabled: false },
  ];
  const parsed = christmasModeSchema.parse(christmas);
  assert.equal(toPublicChristmasMode({ ...parsed, enabled: false }, "Owner A", methods), undefined);
  const welcome = toPublicChristmasMode({ ...parsed, greeting: "", displayName: "" }, "Owner A", methods)!;
  assert.equal(welcome.greeting, DEFAULT_CHRISTMAS_GREETING);
  assert.equal(welcome.displayName, "Owner A");
  assert.deepEqual(welcome.accounts.map((account) => [account.label, account.copyValue, account.displayNumber]), [["GCash", "09171234567", "0917 123 4567"], ["BPI", "123456789012", "1234 5678 9012"]]);
  assert.deepEqual(welcome.qrCodes.map((qr) => qr.imageUrl), ["/api/media/" + qrKey]);
  assert.equal(JSON.stringify(welcome).includes("storageKey"), false);
  assert.deepEqual(toPublicChristmasMode({ ...parsed, showQr: false }, "Owner A", methods)!.qrCodes, []);

  const receivePayments = { enabled: false, methods };
  assert.equal(isPaymentQrShownForChristmas(parsed, receivePayments, qrKey), true, "Christmas can show a QR even while Accept payments is off");
  assert.equal(isPaymentQrShownForChristmas(parsed, receivePayments, offKey), false);
  assert.equal(isPaymentQrShownForChristmas({ ...parsed, showQr: false }, receivePayments, qrKey), false);
  assert.equal(isPaymentQrShownForChristmas({ ...parsed, enabled: false }, receivePayments, qrKey), false);
  assert.equal(isPaymentQrShownForChristmas(undefined, receivePayments, qrKey), false);
});

test("public card mounts the Christmas welcome and the media route honours it", () => {
  const page = source("../src/app/(public)/card/[slug]/page.tsx");
  assert.match(page, /profile\.christmasWelcome \? <ChristmasWelcome/);
  const media = source("../src/app/api/media/[...key]/route.ts");
  assert.match(media, /isPaymentQrShownForChristmas\(profile\.christmas, profile\.receivePayments, storageKey\)/);
  const welcome = source("../src/components/profile/christmas-welcome.tsx");
  assert.match(welcome, /role="dialog"/);
  assert.match(welcome, /aria-modal="true"/);
  assert.doesNotMatch(welcome, /dangerouslySetInnerHTML/);
  const migration = source("../migrations/0036_christmas_mode.sql");
  assert.match(migration, /ALTER TABLE public_profiles ADD COLUMN christmas_json TEXT/);
});

test("Christmas welcome uses the framed card and blinking side lights that stay light on phones", () => {
  const welcome = source("../src/components/profile/christmas-welcome.tsx");
  assert.doesNotMatch(welcome, /tree\.webp|ChristmasTree/);
  assert.match(welcome, /<LightString side="left" \/>/);
  assert.match(welcome, /<LightString side="right" \/>/);
  assert.match(welcome, /christmas-blink-\$\{bulb\.pattern\}/);
  const css = source("../src/styles/themes.css");
  assert.match(css, /border-image-source: url\("\/images\/christmas\/frame\.webp"\)/);
  for (const pattern of [0, 1, 2, 3]) assert.match(css, new RegExp(`@keyframes christmas-blink-${pattern} \\{`));
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^\n]*\.christmas-bulb-lit \{ animation: none; opacity: 1; \}/);
  const frame = readFileSync(new URL("../public/images/christmas/frame.webp", import.meta.url));
  assert.equal(frame.subarray(8, 12).toString("ascii"), "WEBP");
  assert.ok(frame.length < 120_000, "frame stays small for phones");
});

test("Christmas greeting splits into two short lines at the first comma", async () => {
  const { splitChristmasGreeting } = await import("../src/types/christmas.ts");
  assert.deepEqual(splitChristmasGreeting(DEFAULT_CHRISTMAS_GREETING), { lead: "Merry Christmas,", rest: "Ninong at Ninang!" });
  assert.deepEqual(splitChristmasGreeting("Merry Christmas po!"), { lead: "Merry Christmas po!", rest: "" });
  assert.deepEqual(splitChristmasGreeting("Hello,"), { lead: "Hello,", rest: "" });
  assert.deepEqual(splitChristmasGreeting(",Ninong"), { lead: ",Ninong", rest: "" });
});

test("Christmas photo accepts only this kind of media URL", () => {
  const ok = "/api/media/profiles/card-a/christmas/photo-1.jpg";
  assert.equal(christmasModeSchema.parse({ ...christmas, photoUrl: ok }).photoUrl, ok);
  assert.equal(christmasModeSchema.parse(christmas).photoUrl, null, "older saved data without a photo still reads");
  for (const bad of ["https://evil.example/x.jpg", "/api/media/profiles/card-a/profile/photo-1.jpg", "/api/media/profiles/card-a/christmas/../x.jpg", "javascript:alert(1)", "/api/media/profiles/card-a/christmas/photo.gif"]) {
    assert.equal(christmasModeSchema.safeParse({ ...christmas, photoUrl: bad }).success, false, bad);
  }
});

test("Christmas photo is saved only from this card's staged upload and the old one is queued for cleanup", async () => {
  const { sqlite, database } = fixture();
  const stage = (key: string) => sqlite.prepare("INSERT INTO staged_media (storage_key, card_id, media_kind, byte_size) VALUES (?, 'card-a', 'profile', 10)").run(key);
  const firstKey = "profiles/card-a/christmas/first.jpg";
  const secondKey = "profiles/card-a/christmas/second.jpg";
  const url = (key: string) => "/api/media/" + key;
  const start = await getProfileByCardId("card-a", database);

  await assert.rejects(saveOwnerProfile("card-a", input({ christmas: { ...christmas, photoUrl: url(firstKey) } }), [], "session-a", database, { expectedUpdatedAt: start!.updatedAt }), "a photo that was never uploaded is refused");

  stage(firstKey);
  const first = await saveOwnerProfile("card-a", input({ christmas: { ...christmas, photoUrl: url(firstKey) } }), [], "session-a", database, { expectedUpdatedAt: start!.updatedAt });
  assert.equal(first.profile.christmas?.photoUrl, url(firstKey));
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM staged_media WHERE storage_key = ?").get(firstKey)?.n, 0, "the staged row is committed");
  assert.equal(toPublicChristmasMode(first.profile.christmas, "Owner A")?.photoUrl, url(firstKey));

  const foreign = await saveOwnerProfile("card-a", input({ christmas: { ...christmas, photoUrl: "/api/media/profiles/card-b/christmas/other.jpg" } }), [], "session-a", database, { expectedUpdatedAt: first.profile.updatedAt });
  assert.equal(foreign.profile.christmas?.photoUrl, url(firstKey), "another card's photo is ignored");

  stage(secondKey);
  const second = await saveOwnerProfile("card-a", input({ christmas: { ...christmas, photoUrl: url(secondKey) } }), [], "session-a", database, { expectedUpdatedAt: foreign.profile.updatedAt });
  assert.equal(second.profile.christmas?.photoUrl, url(secondKey));
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM media_cleanup_queue WHERE storage_key = ?").get(firstKey)?.n, 1, "the replaced photo is queued for cleanup");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM media_cleanup_queue WHERE storage_key = ?").get(secondKey)?.n, 0);

  const removed = await saveOwnerProfile("card-a", input({ christmas: { ...christmas, photoUrl: null } }), [], "session-a", database, { expectedUpdatedAt: second.profile.updatedAt });
  assert.equal(removed.profile.christmas?.photoUrl, null);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM media_cleanup_queue WHERE storage_key = ?").get(secondKey)?.n, 1, "a removed photo is queued for cleanup");
});

test("Christmas photo upload, media access and cleanup follow the existing rules", async () => {
  const { parseMediaKey } = await import("../src/lib/storage/r2.ts");
  assert.deepEqual(parseMediaKey("profiles/card-a/christmas/photo-1.jpg"), { cardId: "card-a", kind: "christmas" });
  const upload = source("../src/app/api/upload/route.ts");
  assert.match(upload, /if \(kind === "christmas"\)/);
  assert.match(upload, /CHRISTMAS_PHOTO_MAX_BYTES = 2 \* 1024 \* 1024/);
  assert.match(upload, /registerStagedMedia\(session\.cardId, key, "profile", bytes\.byteLength\)/);
  assert.match(upload, /isStructurallyValidJpeg\(bytes\)/);
  const media = source("../src/app/api/media/[...key]/route.ts");
  assert.match(media, /profile\.christmas\?\.photoUrl !== mediaUrlForKey\(storageKey\)/);
  assert.match(media, /if \(!profile\.christmas\.enabled\) \{\s*const owner = await requireOwnerRequest/);
  const cleanup = source("../src/lib/maintenance/scheduled-cleanup.ts");
  assert.match(cleanup, /json_extract\(CASE WHEN json_valid\(p\.christmas_json\) THEN p\.christmas_json ELSE '\{\}' END, '\$\.photoUrl'\) = \?2/);
  const route = source("../src/app/api/owner/profile/route.ts");
  assert.match(route, /parseOwnedProfileMediaUrl\(christmasPhoto, session\.cardId, "christmas"\)/);
  const migrations = readdirSync(new URL("../migrations/", import.meta.url));
  assert.equal(migrations.some((file) => /christmas_photo/.test(file)), false, "no new migration is needed for the photo");
});

test("Christmas welcome keeps each line on one line on a phone and shows the optional photo", () => {
  const welcome = source("../src/components/profile/christmas-welcome.tsx");
  assert.match(welcome, /<FitLine text=\{greeting\.lead\}/);
  assert.match(welcome, /welcome\.photoUrl \? <figure className="christmas-memory">/);
  const css = source("../src/styles/themes.css");
  assert.match(css, /\.christmas-fit \{ display: block; max-width: 100%; white-space: nowrap;/);
  assert.match(css, /calc\(100cqi \/ \(var\(--chars\) \* var\(--fit-ratio\)\)\)/);
  assert.match(css, /\.christmas-welcome-from span \{[^}]*text-overflow: ellipsis; white-space: nowrap; \}/);
  assert.match(css, /@container \(max-width: 290px\) \{ \.christmas-copy/);
  const editor = source("../src/components/editor/christmas-editor.tsx");
  assert.match(editor, /Photo with your ninong or ninang/);
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  assert.match(dashboard, /normalizeGalleryImage\(file\)/);
  assert.match(dashboard, /uploadMedia\(pendingChristmasPhoto\.file, "christmas"\)/);
});
