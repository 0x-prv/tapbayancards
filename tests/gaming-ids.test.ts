import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { filterPublicProfileSections, getProfileNavigationSections } from "../src/lib/profile-sections.ts";
import { ownerProfileUpdateSchema } from "../src/lib/validation/owner.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { profileSectionContentSchema, profileSectionsConfigSchema } from "../src/lib/validation/profile-sections.ts";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { createDefaultSectionConfig, createEmptySectionContent, GAMING_ID_LIMIT, moveSectionEntry, SUGGESTED_GAMES, type GamingIdEntry } from "../src/types/profile-sections.ts";
import { toProfileDraft, validateDraft } from "../src/components/owner/owner-types.ts";
import { copyGamingUid, GAMING_UID_COPY_FAILED_MESSAGE } from "../src/components/profile/gaming-id-copy.ts";
import type { ProfileRecord } from "../src/types/database.ts";

type SqliteValue = string | number | null | Uint8Array;
type SqliteDatabase = { exec(sql: string): void; prepare(sql: string): { run(...values: SqliteValue[]): { changes: number }; get(...values: SqliteValue[]): Record<string, unknown> | undefined; all(...values: SqliteValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

const mlbb: GamingIdEntry = { id: "game-mlbb", game: "Mobile Legends: Bang Bang", username: "CaseyPlays", uid: "123456789 (1234)" };
const valorant: GamingIdEntry = { id: "game-valorant", game: "Valorant", username: "", uid: "Casey#PH1" };
const custom: GamingIdEntry = { id: "game-custom", game: "Our Indie Tactics Game", username: "casey", uid: "UID-0042" };

function makeDatabase(row?: { sectionsConfigJson?: string | null; sectionContentJson?: string | null }) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  const files = readdirSync(new URL("../migrations/", import.meta.url)).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const file of files) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  sqlite.prepare("INSERT INTO nfc_cards (id, card_code, industry_id, status) VALUES (?, ?, ?, ?)").run("card-1", "CARD-1", "freelancer", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,bio,phone,email,industry_id,appearance_mode,skills_json,certifications_json,business_name,business_description,business_services_json,business_links_json,resume_is_public,sections_config_json,section_content_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("profile-1", "card-1", "casey", "Casey", "Gamer", "Studio", "", "123", "casey@example.com", "freelancer", "light", "[]", "[]", "", "", "[]", "[]", 0, row?.sectionsConfigJson ?? null, row?.sectionContentJson ?? null, "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  const database = {
    prepare(query: string) {
      let values: unknown[] = [];
      return {
        bind(...args: unknown[]) { values = args; return this; },
        run() { const result = sqlite.prepare(query).run(...values as never[]); return { meta: { changes: Number(result.changes) } }; },
        first() { return sqlite.prepare(query).get(...values as never[]) ?? null; },
        all() { return { results: sqlite.prepare(query).all(...values as never[]) }; },
      };
    },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) {
      sqlite.exec("BEGIN");
      try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; }
      catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  return { sqlite, database: database as unknown as D1Database };
}

const baseInput = { name: "Casey", title: "Gamer", business: "Studio", bio: "", industry: "freelancer", contact: { phone: "123", email: "casey@example.com" } };
const profileInput = (extra: Record<string, unknown> = {}) => profileFieldsSchema.parse({ ...baseInput, ...extra });

function makeProfile(gamingIds: GamingIdEntry[], configure?: (config: ReturnType<typeof createDefaultSectionConfig>) => void) {
  const sectionsConfig = createDefaultSectionConfig();
  configure?.(sectionsConfig);
  return {
    slug: "casey", name: "Casey", title: "Gamer", business: "", bio: "", phone: "123", email: "casey@example.com", industry: "default", socials: [], portfolio: [],
    skills: [], certifications: [], businessName: "", businessDescription: "", businessServices: [], businessLinks: [], businessWebsite: "",
    sectionsConfig, sectionContent: { ...createEmptySectionContent(), gamingIds },
  } as Parameters<typeof getProfileNavigationSections>[0];
}

test("Gaming IDs is a built-in section stored in section content, with suggestions that do not restrict game names", () => {
  const entry = createDefaultSectionConfig().sections.find((section) => section.id === "gaming-ids");
  assert.deepEqual(entry, { id: "gaming-ids", type: "gaming-ids", title: "Gaming IDs", icon: "gamepad", enabled: true, order: 17 });
  assert.deepEqual(createEmptySectionContent().gamingIds, []);
  for (const game of ["Mobile Legends: Bang Bang", "Call of Duty: Mobile", "PUBG Mobile", "Roblox", "Valorant", "Wild Rift"]) assert.ok((SUGGESTED_GAMES as readonly string[]).includes(game));
  assert.equal(profileSectionContentSchema.safeParse({ ...createEmptySectionContent(), gamingIds: [custom] }).success, true);
});

test("multiple gaming accounts validate, reorder, and are bounded", () => {
  const content = { ...createEmptySectionContent(), gamingIds: [mlbb, valorant, custom] };
  const parsed = profileSectionContentSchema.parse(content);
  assert.deepEqual(parsed.gamingIds, [mlbb, valorant, custom]);
  assert.deepEqual(moveSectionEntry(content.gamingIds, 2, -1).map((entry) => entry.id), ["game-mlbb", "game-custom", "game-valorant"]);
  const tooMany = Array.from({ length: GAMING_ID_LIMIT + 1 }, (_, index) => ({ ...mlbb, id: `game-${index}abc` }));
  assert.equal(profileSectionContentSchema.safeParse({ ...createEmptySectionContent(), gamingIds: tooMany }).success, false);
  assert.equal(profileSectionContentSchema.safeParse({ ...createEmptySectionContent(), gamingIds: tooMany.slice(0, GAMING_ID_LIMIT) }).success, true);
});

test("malformed or incomplete gaming entries are rejected", () => {
  const check = (entry: unknown) => profileSectionContentSchema.safeParse({ ...createEmptySectionContent(), gamingIds: [entry] }).success;
  assert.equal(check({ ...mlbb, game: "   " }), false, "game name is required");
  assert.equal(check({ ...mlbb, uid: "" }), false, "UID is required");
  assert.equal(check({ ...mlbb, uid: "123\n456" }), false, "UID is a single line");
  assert.equal(check({ ...mlbb, uid: "123​456" }), false, "UID has no invisible format characters");
  assert.equal(check({ ...mlbb, uid: "9".repeat(65) }), false);
  assert.equal(check({ ...mlbb, game: "G".repeat(81) }), false);
  assert.equal(check({ ...mlbb, username: "u".repeat(65) }), false);
  assert.equal(check({ ...mlbb, id: "x" }), false);
  assert.equal(check({ ...mlbb, server: "Asia" }), false, "unknown fields are rejected");
  assert.equal(check({ id: mlbb.id, game: mlbb.game, uid: mlbb.uid }), false, "username key must be present (may be empty)");
  assert.equal(check({ ...mlbb, username: "" }), true, "username is optional");
  assert.equal(profileSectionContentSchema.safeParse({ ...createEmptySectionContent(), gamingIds: [mlbb, { ...valorant, id: mlbb.id }] }).success, false, "duplicate IDs");
  const trimmed = profileSectionContentSchema.parse({ ...createEmptySectionContent(), gamingIds: [{ ...mlbb, uid: "  123456789  " }] });
  assert.equal(trimmed.gamingIds?.[0]?.uid, "123456789");
});

test("legacy content and section settings saved before Gaming IDs still parse", () => {
  const legacyContent: Record<string, unknown> = { ...createEmptySectionContent() };
  delete legacyContent.gamingIds;
  assert.equal(profileSectionContentSchema.safeParse(legacyContent).success, true);

  const legacySections = createDefaultSectionConfig().sections.filter((section) => section.id !== "gaming-ids" && section.id !== "reviews").map((section) => ({ ...section }));
  legacySections.find((section) => section.id === "skills")!.enabled = false;
  const customs = Array.from({ length: 12 }, (_, index) => ({ id: `custom-legacy${index}x`, type: "custom" as const, title: "Notes", icon: "star" as const, enabled: true, order: legacySections.length + index }));
  const parsed = profileSectionsConfigSchema.parse({ version: 1, sections: [...legacySections, ...customs] });
  assert.equal(parsed.sections.length, 31);
  const appended = parsed.sections.at(-2)!;
  assert.deepEqual(appended, { id: "gaming-ids", type: "gaming-ids", title: "Gaming IDs", icon: "gamepad", enabled: true, order: 29 });
  assert.deepEqual(parsed.sections.at(-1), { id: "reviews", type: "reviews", title: "Reviews", icon: "star", enabled: false, order: 30 });
  assert.equal(parsed.sections.find((section) => section.id === "skills")?.enabled, false, "saved preferences are untouched");
  assert.deepEqual(parsed.sections.slice(0, -2).map((section) => section.order), [...legacySections, ...customs].map((section) => section.order));
});

test("saving and retrieving gaming IDs, then editing and deleting entries", async () => {
  const { database, sqlite } = makeDatabase();
  const content = { ...createEmptySectionContent(), gamingIds: [mlbb, valorant] };
  await saveOwnerProfile("card-1", profileInput({ sectionsConfig: createDefaultSectionConfig(), sectionContent: content }), [], "owner-session", database);
  let persisted = await getProfileByCardId("card-1", database);
  assert.deepEqual(persisted?.sectionContent.gamingIds, [mlbb, valorant]);
  assert.match(String(sqlite.prepare("SELECT section_content_json FROM public_profiles WHERE card_id='card-1'").get()?.section_content_json), /"gamingIds":\[/);

  const edited = [{ ...valorant, username: "CaseyVal" }, { ...mlbb, uid: "987654321 (4321)" }, custom];
  await saveOwnerProfile("card-1", profileInput({ sectionsConfig: persisted!.sectionsConfig, sectionContent: { ...persisted!.sectionContent, gamingIds: edited } }), [], "owner-session", database);
  persisted = await getProfileByCardId("card-1", database);
  assert.deepEqual(persisted?.sectionContent.gamingIds, edited, "edits and new order are saved");

  await saveOwnerProfile("card-1", profileInput({ sectionsConfig: persisted!.sectionsConfig, sectionContent: { ...persisted!.sectionContent, gamingIds: edited.filter((entry) => entry.id !== "game-mlbb") } }), [], "owner-session", database);
  persisted = await getProfileByCardId("card-1", database);
  assert.deepEqual(persisted?.sectionContent.gamingIds?.map((entry) => entry.id), ["game-valorant", "game-custom"]);
});

test("gaming IDs are preserved when other profile data and sections are saved or reordered", async () => {
  const { database } = makeDatabase();
  const content = { ...createEmptySectionContent(), gamingIds: [mlbb, valorant] };
  await saveOwnerProfile("card-1", profileInput({ sectionsConfig: createDefaultSectionConfig(), sectionContent: content }), [], "owner-session", database);

  // A save that leaves section content out entirely (legacy-shaped request).
  await saveOwnerProfile("card-1", profileInput({ name: "Casey Edited", bio: "Updated bio" }), [], "owner-session", database);
  let persisted = await getProfileByCardId("card-1", database);
  assert.equal(persisted?.name, "Casey Edited");
  assert.deepEqual(persisted?.sectionContent.gamingIds, [mlbb, valorant]);

  // Another section's content changes, and the section order changes.
  const reordered = structuredClone(persisted!.sectionsConfig);
  const sorted = [...reordered.sections].sort((a, b) => a.order - b.order);
  const gaming = sorted.splice(sorted.findIndex((section) => section.id === "gaming-ids"), 1)[0]!;
  sorted.unshift(gaming);
  reordered.sections = sorted.map((section, order) => ({ ...section, order }));
  const withExperience = { ...persisted!.sectionContent, experience: [{ id: "exp-one", position: "Streamer", company: "Self", startDate: "2022-01", endDate: null, current: true, description: "" }] };
  await saveOwnerProfile("card-1", profileInput({ sectionsConfig: reordered, sectionContent: withExperience }), [], "owner-session", database);
  persisted = await getProfileByCardId("card-1", database);
  assert.deepEqual(persisted?.sectionContent.gamingIds, [mlbb, valorant]);
  assert.equal(persisted?.sectionContent.experience.length, 1);
  assert.equal(persisted?.sectionsConfig.sections.find((section) => section.id === "gaming-ids")?.order, 0);

  // An editor that predates Gaming IDs sends section content without the key.
  const staleContent: Record<string, unknown> = { ...persisted!.sectionContent };
  delete staleContent.gamingIds;
  const staleRequest = ownerProfileUpdateSchema.parse({ cardId: "card-1", profile: { ...baseInput, sectionsConfig: persisted!.sectionsConfig, sectionContent: staleContent }, socialLinks: [] });
  await saveOwnerProfile("card-1", staleRequest.profile, [], "owner-session", database);
  persisted = await getProfileByCardId("card-1", database);
  assert.deepEqual(persisted?.sectionContent.gamingIds, [mlbb, valorant]);
});

test("rows saved before Gaming IDs read with an empty list and an appended section", async () => {
  const legacySections = createDefaultSectionConfig().sections.filter((section) => section.id !== "gaming-ids" && section.id !== "reviews").map((section) => section.id === "projects" ? { ...section, title: "Selected Work" } : section);
  const legacyContent: Record<string, unknown> = { ...createEmptySectionContent(), products: [{ id: "product-one", name: "Coaching", description: "" }] };
  delete legacyContent.gamingIds;
  const { database } = makeDatabase({ sectionsConfigJson: JSON.stringify({ version: 1, sections: legacySections }), sectionContentJson: JSON.stringify(legacyContent) });
  const persisted = await getProfileByCardId("card-1", database);
  assert.equal(persisted?.sectionsConfig.sections.find((section) => section.id === "projects")?.title, "Selected Work", "saved settings are not reset to defaults");
  assert.equal(persisted?.sectionsConfig.sections.find((section) => section.id === "gaming-ids")?.order, legacySections.length);
  assert.equal(persisted?.sectionContent.products.length, 1);
  assert.deepEqual(persisted?.sectionContent.gamingIds, []);
});

test("the public section is hidden when empty, disabled, or incomplete, and shows complete entries", () => {
  assert.equal(getProfileNavigationSections(makeProfile([])).some((section) => section.id === "gaming-ids"), false);
  assert.equal(getProfileNavigationSections(makeProfile([{ ...mlbb, uid: "" }, { ...valorant, game: "" }])).some((section) => section.id === "gaming-ids"), false);

  const visible = makeProfile([mlbb, { ...valorant, uid: "" }]);
  assert.equal(getProfileNavigationSections(visible).some((section) => section.id === "gaming-ids"), true);
  assert.deepEqual(filterPublicProfileSections(visible).sectionContent?.gamingIds, [mlbb], "incomplete entries never reach visitors");

  const disabled = makeProfile([mlbb], (config) => { config.sections = config.sections.map((section) => section.id === "gaming-ids" ? { ...section, enabled: false } : section); });
  assert.equal(getProfileNavigationSections(disabled).some((section) => section.id === "gaming-ids"), false);
  const filtered = filterPublicProfileSections(disabled);
  assert.deepEqual(filtered.sectionContent?.gamingIds, []);
  assert.equal(filtered.sectionsConfig?.sections.some((section) => section.id === "gaming-ids"), false);
});

test("the public API strips gaming IDs from a disabled section", () => {
  const settings = createDefaultSectionConfig();
  settings.sections = settings.sections.map((section) => section.id === "gaming-ids" ? { ...section, enabled: false } : section);
  const record = {
    id: "profile-id", cardId: "card-id", slug: "casey", name: "Casey", title: "Gamer", business: "", bio: "", phone: "123", email: "casey@example.com", industry: "default",
    profileImageUrl: null, profileImageAdjustment: { x: 50, y: 50, zoom: 1 }, profilePhotoStyle: "classic-circle", coverImageUrl: null, coverImageAdjustment: { x: 50, y: 50, zoom: 1 }, professionCover: null,
    sectionsConfig: settings, sectionContent: { ...createEmptySectionContent(), gamingIds: [mlbb] }, appearanceMode: "light", ctaLabel: null, ctaUrl: null, skills: [], certifications: [], businessName: "", businessDescription: "", businessLogoUrl: null, businessWebsite: null, businessServices: [], businessLinks: [], resume: null, createdAt: "now", updatedAt: "now",
  } as unknown as ProfileRecord;
  const hidden = serializeLivePublicProfile({ profile: record, socialLinks: [], portfolio: [] });
  assert.equal(JSON.stringify(hidden).includes(mlbb.uid), false);
  const shown = serializeLivePublicProfile({ profile: { ...record, sectionsConfig: createDefaultSectionConfig() }, socialLinks: [], portfolio: [] });
  assert.deepEqual(shown.profile.sectionContent?.gamingIds, [mlbb]);
});

test("owner draft clones gaming IDs and routes incomplete entries back to the Gaming IDs editor", () => {
  const profile = makeProfile([mlbb]) as Parameters<typeof toProfileDraft>[0];
  const draft = toProfileDraft(profile);
  assert.deepEqual(draft.sectionContent.gamingIds, [mlbb]);
  assert.notEqual(draft.sectionContent.gamingIds?.[0], mlbb, "entries are copied, not shared");
  const legacyContent: Record<string, unknown> = { ...profile.sectionContent };
  delete legacyContent.gamingIds;
  const legacy = toProfileDraft({ ...profile, sectionContent: legacyContent } as Parameters<typeof toProfileDraft>[0]);
  assert.deepEqual(legacy.sectionContent.gamingIds, []);

  draft.sectionContent = { ...draft.sectionContent, gamingIds: [mlbb, { ...valorant, uid: " " }] };
  let errors = validateDraft(draft);
  assert.equal(errors.contentSection, "gaming-ids");
  assert.equal(errors.content, "Gaming IDs: Add a player ID or UID to continue.");
  draft.sectionContent = { ...draft.sectionContent, gamingIds: [{ ...mlbb, game: "" }] };
  errors = validateDraft(draft);
  assert.equal(errors.content, "Gaming IDs: Add a game name to continue.");
  draft.sectionContent = { ...draft.sectionContent, gamingIds: [mlbb, valorant] };
  assert.equal(validateDraft(draft).content, undefined);
});

test("Copy UID writes exactly the UID and reports clipboard failures", async () => {
  const written: string[] = [];
  assert.deepEqual(await copyGamingUid(mlbb.uid, { writeText: async (value) => { written.push(value); } }), { success: true });
  assert.deepEqual(await copyGamingUid(valorant.uid, { writeText: async (value) => { written.push(value); } }), { success: true });
  assert.deepEqual(written, ["123456789 (1234)", "Casey#PH1"], "no game name, label, or formatting is added");
  assert.deepEqual(await copyGamingUid(mlbb.uid, { writeText: async () => { throw new DOMException("Denied", "NotAllowedError"); } }), { success: false, message: GAMING_UID_COPY_FAILED_MESSAGE });
  assert.deepEqual(await copyGamingUid(""), { success: false, message: GAMING_UID_COPY_FAILED_MESSAGE });
});

test("public renderer and owner editor wire Gaming IDs through the shared section architecture", () => {
  const renderer = read("../src/components/profile/profile-section-content.tsx");
  assert.match(renderer, /case "gaming-ids"[\s\S]*publicGamingIds[\s\S]*<GamingIdsList entries=\{entries\} \/>/);
  const list = read("../src/components/profile/gaming-ids.tsx");
  assert.match(list, /copyGamingUid\(entry\.uid\)/);
  assert.match(list, /"Copy UID"/);
  assert.match(list, /role="status"/);
  const editor = read("../src/components/editor/sections-editor.tsx");
  assert.match(editor, /selectedContentId === "gaming-ids"/);
  assert.match(editor, /<datalist id="gaming-id-game-suggestions">/);
  assert.match(editor, /onChange\(moveSectionEntry\(entries, i, -1\)\)/);
  assert.match(read("../src/components/owner/owner-dashboard.tsx"), /"gaming-ids": "Add the games you play/);
});
