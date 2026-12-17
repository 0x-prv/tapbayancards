import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { buildVCardDataUrl, buildVCardLines, sanitizeVCardFilename } from "../src/lib/vcard.ts";
import { getProfileIdentityLines, normalizeProfileIdentity, type ProfileIdentity } from "../src/types/profile-identity.ts";
import { toProfileDraft, validateDraft } from "../src/components/owner/owner-types.ts";
import { validateActivationStep } from "../src/components/owner/activation-steps.ts";
import { createEmptySectionContent } from "../src/types/profile-sections.ts";
import { profileSectionContentSchema } from "../src/lib/validation/profile-sections.ts";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

const migrationFiles = readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
const IDENTITY_MIGRATION = "0033_profile_identity.sql";
function runMigration(sqlite: SqliteDb, file: string) {
  sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
}

/** beforeIdentityMigration leaves the database at the schema the previous application version ran on. */
function fixture({ beforeIdentityMigration = false } = {}) {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of migrationFiles) if (!beforeIdentityMigration || file < IDENTITY_MIGRATION) runMigration(sqlite, file);
  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,industry_id,status) VALUES (?,?,?,?)").run("card-identity", "CARD-IDENTITY", "barbershop", "active");
  // A legacy row: no identity anywhere, section content saved before this change.
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,section_content_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run("profile-identity", "card-identity", "identity-owner", "Ana Reyes", "Designer", "Reyes Studio", "barbershop", "light", JSON.stringify({ ...createEmptySectionContent(), location: { address: "Manila" } }), "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  const database = {
    prepare(sql: string) { let values: unknown[] = []; return { bind(...next: unknown[]) { values = next; return this; }, run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; }, first() { return sqlite.prepare(sql).get(...values as SqlValue[]) ?? null; }, all() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) }; } }; },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) { sqlite.exec("BEGIN"); try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } },
  };
  return { sqlite, database: database as unknown as D1Database };
}

const base = { bio: "", industry: "barbershop", contact: { phone: "", email: "owner@example.com" } };
function vcard(profile: Parameters<typeof buildVCardLines>[0]) {
  return buildVCardLines(profile);
}
function field(lines: string[], name: string) {
  return lines.find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1);
}
const student: ProfileIdentity = { profileType: "student", profileTypes: ["student"], studentStatus: "College Student", school: "University of the Philippines", course: "BS Computer Science", ign: "", mainGame: "", team: "" };

test("a professional profile saves with full name, job title, and company all empty", () => {
  const parsed = profileFieldsSchema.safeParse({ ...base, name: "", title: "", business: "" });
  assert.equal(parsed.success, true);
  // Omitted entirely is also accepted and stored as empty strings.
  const omitted = profileFieldsSchema.parse(base);
  assert.deepEqual([omitted.name, omitted.title, omitted.business], ["", "", ""]);
  assert.equal(omitted.identity, undefined);

  const draft = toProfileDraft({ slug: "x", name: "", title: "", business: "", bio: "", phone: "123", email: "owner@example.com", industry: "barbershop" });
  const errors = validateDraft(draft);
  assert.equal(errors.name, undefined);
  assert.equal(errors.title, undefined);
  assert.equal(errors.business, undefined);
  assert.deepEqual(validateActivationStep(draft, true, 2), {});
});

test("a professional profile with optional fields filled validates and shows them", () => {
  const parsed = profileFieldsSchema.parse({ ...base, name: " Ana Reyes ", title: "Designer", business: "Reyes Studio", identity: { profileType: "professional" } });
  assert.equal(parsed.name, "Ana Reyes");
  assert.deepEqual(parsed.identity, { profileType: "professional", profileTypes: ["professional"], studentStatus: "", school: "", course: "", ign: "", mainGame: "", team: "" });
  assert.deepEqual(getProfileIdentityLines(parsed).map((line) => line.value), ["Designer", "Reyes Studio"]);
  assert.equal(profileFieldsSchema.safeParse({ ...base, name: "x".repeat(121) }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...base, identity: { profileType: "teacher" } }).success, false);
});

test("a student profile validates its own optional fields and shows them instead of job title and company", () => {
  const parsed = profileFieldsSchema.parse({ ...base, name: "Juan Cruz", title: "Old Job", business: "Old Company", identity: student });
  assert.deepEqual(parsed.identity, student);
  assert.deepEqual(getProfileIdentityLines(parsed).map((line) => line.value), ["College Student", "BS Computer Science", "University of the Philippines"]);
  assert.equal(profileFieldsSchema.safeParse({ ...base, identity: { profileType: "student" } }).success, true);
  assert.deepEqual(getProfileIdentityLines({ name: "", title: "Old Job", business: "Old Company", identity: { profileType: "student" } }), []);
  assert.equal(profileFieldsSchema.safeParse({ ...base, identity: { ...student, school: "x".repeat(161) } }).success, false);
});

test("switching between professional and student keeps both sets of data through saves", async () => {
  const { sqlite, database } = fixture();
  let current = await getProfileByCardId("card-identity", database);
  assert.deepEqual(current?.identity, normalizeProfileIdentity(undefined));

  let saved = await saveOwnerProfile("card-identity", profileFieldsSchema.parse({ ...base, name: "Ana Reyes", title: "Designer", business: "Reyes Studio", identity: student }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.deepEqual(saved.profile.identity, student);
  assert.equal(saved.profile.title, "Designer");
  assert.equal(saved.profile.business, "Reyes Studio");
  // Section content stored next to the identity is untouched.
  assert.equal(saved.profile.sectionContent.location?.address, "Manila");
  assert.equal(saved.profile.sectionContent && "identity" in saved.profile.sectionContent, false);

  current = await getProfileByCardId("card-identity", database);
  saved = await saveOwnerProfile("card-identity", profileFieldsSchema.parse({ ...base, name: "Ana Reyes", title: "Designer", business: "Reyes Studio", identity: { ...current!.identity!, profileType: "professional" } }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.deepEqual(saved.profile.identity, { ...student, profileType: "professional", profileTypes: ["professional", "student"] });
  assert.equal(saved.profile.title, "Designer");

  // A save that does not send identity keeps what is stored.
  current = await getProfileByCardId("card-identity", database);
  saved = await saveOwnerProfile("card-identity", profileFieldsSchema.parse({ ...base, name: "Ana Reyes", title: "Designer", business: "Reyes Studio" }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.deepEqual(saved.profile.identity, { ...student, profileType: "professional", profileTypes: ["professional", "student"] });
  assert.equal(JSON.parse(String(sqlite.prepare("SELECT identity_json FROM public_profiles WHERE card_id=?").get("card-identity")?.identity_json)).school, student.school);

  // The editor draft also keeps both sets when the type is toggled.
  const draft = toProfileDraft({ slug: "x", name: "Ana", title: "Designer", business: "Reyes Studio", bio: "", phone: "", email: "", industry: "barbershop", identity: student });
  const toggled = { ...draft, identity: { ...draft.identity!, profileType: "professional" as const } };
  assert.deepEqual(toProfileDraft(toggled).identity, { ...student, profileType: "professional", profileTypes: ["professional", "student"] });
  assert.equal(toProfileDraft(toggled).title, "Designer");
});

test("existing profiles without identity data stay professional and compatible", () => {
  assert.deepEqual(normalizeProfileIdentity(undefined), { profileType: "professional", profileTypes: ["professional"], studentStatus: "", school: "", course: "", ign: "", mainGame: "", team: "" });
  assert.deepEqual(normalizeProfileIdentity({ profileType: "unknown", school: 42 }), { profileType: "professional", profileTypes: ["professional"], studentStatus: "", school: "", course: "", ign: "", mainGame: "", team: "" });
  assert.deepEqual(toProfileDraft({ slug: "x", name: "Ana", title: "Designer", business: "Studio", bio: "", phone: "", email: "", industry: "barbershop" }).identity, normalizeProfileIdentity(undefined));
  const legacy = { slug: "x", name: "Ana Reyes", title: "Designer", business: "Reyes Studio", phone: "", email: "" };
  assert.deepEqual(getProfileIdentityLines(legacy).map((line) => line.value), ["Designer", "Reyes Studio"]);
  const lines = vcard({ ...legacy });
  assert.equal(field(lines, "FN"), "Ana Reyes");
  assert.equal(field(lines, "ORG"), "Reyes Studio");
  assert.equal(field(lines, "TITLE"), "Designer");
});

test("Save Contact always names the contact from Full Name, never from Company / Business", () => {
  const professional = vcard({ name: "Ana Reyes", title: "Designer", business: "Reyes Studio", phone: "+639171234567", email: "ana@example.com", identity: { profileType: "professional" } });
  assert.equal(field(professional, "FN"), "Ana Reyes");
  assert.equal(field(professional, "N"), ";Ana Reyes;;;");
  assert.equal(field(professional, "ORG"), "Reyes Studio");
  assert.equal(professional.filter((line) => line.includes("Reyes Studio")).length, 1);

  // Empty full name: the contact gets no name, and the company is kept only in NOTE.
  const nameless = vcard({ name: "  ", title: "Designer", business: "Reyes Studio", phone: "", email: "", identity: { profileType: "professional" } });
  assert.equal(field(nameless, "FN"), "");
  assert.equal(field(nameless, "N"), ";;;;");
  assert.equal(field(nameless, "ORG"), undefined);
  assert.equal(field(nameless, "NOTE"), "Company / Business: Reyes Studio");
  assert.equal(sanitizeVCardFilename(""), "tapbayan-contact.vcf");

  // All optional fields empty: no blank ORG/TITLE lines.
  const empty = vcard({ name: "", title: "", business: "", phone: "", email: "" });
  assert.deepEqual(empty, ["BEGIN:VCARD", "VERSION:3.0", "N:;;;;", "FN:", "END:VCARD"]);
});

test("Save Contact for students uses Full Name, school as organization, and never the stored company", () => {
  const lines = vcard({ name: "Juan Cruz", title: "Old Job", business: "Old Company", phone: "", email: "juan@example.com", identity: student });
  assert.equal(field(lines, "FN"), "Juan Cruz");
  assert.equal(field(lines, "ORG"), "University of the Philippines");
  assert.equal(field(lines, "TITLE"), "College Student\\, BS Computer Science");
  assert.equal(lines.some((line) => line.includes("Old Company") || line.includes("Old Job")), false);

  const courseOnly = vcard({ name: "Juan Cruz", title: "", business: "", phone: "", email: "", identity: { profileType: "student", course: "BS Nursing" } });
  assert.equal(field(courseOnly, "ORG"), undefined);
  assert.equal(field(courseOnly, "TITLE"), "BS Nursing");

  const decoded = decodeURIComponent(buildVCardDataUrl({ name: "", title: "", business: "", phone: "", email: "", identity: student }).split(",")[1]!);
  assert.match(decoded, /FN:\r\n/);
  assert.doesNotMatch(decoded, /ORG:/);
  assert.match(decoded, /NOTE:School \/ University: University of the Philippines/);
});

test("the public profile serializer carries identity to the public page", () => {
  const record = { id: "p", cardId: "c", slug: "s", name: "Juan", title: "", business: "", identity: student, bio: "", phone: "", email: "", industry: "barbershop", profileImageUrl: null, coverImageUrl: null, ctaLabel: null, ctaUrl: null, appearanceMode: "light", sectionContent: createEmptySectionContent(), createdAt: "", updatedAt: "" };
  const serialized = serializeLivePublicProfile({ profile: record as never, socialLinks: [], portfolio: [] });
  assert.deepEqual(serialized.profile.identity, student);
});

function storedColumns(sqlite: SqliteDb) {
  const row = sqlite.prepare("SELECT section_content_json, identity_json FROM public_profiles WHERE card_id=?").get("card-identity")!;
  return { sectionContent: JSON.parse(String(row.section_content_json)), identity: row.identity_json === null ? null : JSON.parse(String(row.identity_json)) };
}
const saveInput = (extra: Record<string, unknown> = {}) => profileFieldsSchema.parse({ ...base, name: "Ana Reyes", title: "Designer", business: "Reyes Studio", ...extra });

test("identity is stored in identity_json and section_content_json keeps its original shape", async () => {
  const { sqlite, database } = fixture();
  assert.equal(storedColumns(sqlite).identity, null);
  const current = await getProfileByCardId("card-identity", database);
  await saveOwnerProfile("card-identity", saveInput({ identity: student }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  const stored = storedColumns(sqlite);
  assert.deepEqual(stored.identity, student);
  assert.equal("identity" in stored.sectionContent, false);
  // The previous version's strict section schema still accepts what is stored.
  assert.equal(profileSectionContentSchema.safeParse(stored.sectionContent).success, true);
  assert.deepEqual(stored.sectionContent, { ...createEmptySectionContent(), location: { address: "Manila" } });
});

test("existing profiles without identity_json read as Professional with their sections intact", async () => {
  const { sqlite, database } = fixture();
  const profile = await getProfileByCardId("card-identity", database);
  assert.deepEqual(profile?.identity, { profileType: "professional", profileTypes: ["professional"], studentStatus: "", school: "", course: "", ign: "", mainGame: "", team: "" });
  assert.equal(profile?.sectionContent.location?.address, "Manila");
  assert.deepEqual([profile?.name, profile?.title, profile?.business], ["Ana Reyes", "Designer", "Reyes Studio"]);
  sqlite.prepare("UPDATE public_profiles SET identity_json=? WHERE card_id=?").run("not json", "card-identity");
  assert.equal((await getProfileByCardId("card-identity", database))?.identity?.profileType, "professional");
});

test("professional and student identities persist across reads", async () => {
  const { database } = fixture();
  let current = await getProfileByCardId("card-identity", database);
  await saveOwnerProfile("card-identity", saveInput({ identity: student }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.deepEqual((await getProfileByCardId("card-identity", database))?.identity, student);
  current = await getProfileByCardId("card-identity", database);
  await saveOwnerProfile("card-identity", saveInput({ identity: { profileType: "professional" } }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  const reread = await getProfileByCardId("card-identity", database);
  assert.deepEqual(reread?.identity, { profileType: "professional", profileTypes: ["professional"], studentStatus: "", school: "", course: "", ign: "", mainGame: "", team: "" });
  assert.equal(reread?.business, "Reyes Studio");
});

test("saving profile sections never deletes identity", async () => {
  const { sqlite, database } = fixture();
  let current = await getProfileByCardId("card-identity", database);
  await saveOwnerProfile("card-identity", saveInput({ identity: student }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  current = await getProfileByCardId("card-identity", database);
  const nextContent = { ...current!.sectionContent, location: { address: "Quezon City" } };
  await saveOwnerProfile("card-identity", saveInput({ sectionContent: nextContent }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  const stored = storedColumns(sqlite);
  assert.equal(stored.sectionContent.location.address, "Quezon City");
  assert.deepEqual(stored.identity, student);
});

test("saving identity never overwrites profile sections", async () => {
  const { sqlite, database } = fixture();
  const before = storedColumns(sqlite).sectionContent;
  const current = await getProfileByCardId("card-identity", database);
  await saveOwnerProfile("card-identity", saveInput({ identity: student }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.deepEqual(storedColumns(sqlite).sectionContent, before);
});

test("the identity migration keeps existing rows and moves identity out of section_content_json", () => {
  const { sqlite } = fixture({ beforeIdentityMigration: true });
  const legacyContent = JSON.stringify({ ...createEmptySectionContent(), location: { address: "Manila" } });
  // A second profile saved by the unreleased build that embedded identity.
  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,industry_id,status) VALUES (?,?,?,?)").run("card-embedded", "CARD-EMBEDDED", "barbershop", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,section_content_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run("profile-embedded", "card-embedded", "embedded-owner", "Juan Cruz", "", "", "barbershop", "light", JSON.stringify({ ...createEmptySectionContent(), identity: student }), "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  runMigration(sqlite, IDENTITY_MIGRATION);

  const legacy = sqlite.prepare("SELECT section_content_json, identity_json FROM public_profiles WHERE card_id=?").get("card-identity")!;
  assert.equal(legacy.section_content_json, legacyContent);
  assert.equal(legacy.identity_json, null);

  const embedded = sqlite.prepare("SELECT section_content_json, identity_json FROM public_profiles WHERE card_id=?").get("card-embedded")!;
  assert.deepEqual(JSON.parse(String(embedded.identity_json)), student);
  assert.deepEqual(JSON.parse(String(embedded.section_content_json)), createEmptySectionContent());
});
