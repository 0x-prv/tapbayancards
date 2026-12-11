import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { ownerPortfolioSnapshotSchema } from "../src/lib/validation/owner.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { removeUncommittedStagedPortfolioMedia } from "../src/lib/db/portfolio.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "../src/types/profile-sections.ts";
import { createDraftPortfolioImageId } from "../src/types/portfolio.ts";
import type { D1Database } from "@cloudflare/workers-types";

type SqliteValue = string | number | null | Uint8Array;
type SqliteDatabase = { exec(sql: string): void; prepare(sql: string): { run(...values: SqliteValue[]): { changes: number }; get(...values: SqliteValue[]): Record<string, unknown> | undefined; all(...values: SqliteValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };

const validProject = {
  id: "draft-project-1",
  title: "New work",
  category: "Design",
  description: "A project",
  projectDate: "",
  externalUrl: "",
  featured: false,
  sortOrder: 0,
  images: [{ id: "draft-image-1", storageKey: "profiles/card-1/portfolio/a.webp", imageUrl: "/api/media/profiles/card-1/portfolio/a.webp", altText: "Work sample", sortOrder: 0, adjustment: { x: 50, y: 50, zoom: 1 } }],
};

function makeDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  const migrationFiles = readdirSync(new URL("../migrations/", import.meta.url)).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const file of migrationFiles) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  assert.ok(migrationFiles.includes("0026_expand_social_platforms.sql"), "integration schema must include migration 0026");
  sqlite.prepare("INSERT INTO nfc_cards (id, card_code, industry_id, status) VALUES (?, ?, ?, ?)").run("card-1", "CARD-1", "barbershop", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,bio,phone,email,industry_id,appearance_mode,skills_json,certifications_json,business_name,business_description,business_services_json,business_links_json,resume_is_public,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run("profile-1", "card-1", "owner", "Old Name", "Maker", "Studio", "", "123", "old@example.com", "barbershop", "light", "[]", "[]", "", "", "[]", "[]", 0, "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  sqlite.prepare("INSERT INTO portfolio_projects (id,profile_id,title,category,description,featured,sort_order) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?)").run("legacy-project", "profile-1", "Legacy", "General", "", 0, 0, "delete-project", "profile-1", "Delete me", "General", "", 0, 1);
  sqlite.prepare("INSERT INTO portfolio_project_images (id,project_id,storage_key,image_url,alt_text,sort_order,adjustment_json) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?),(?,?,?,?,?,?,?)").run("legacy-image", "legacy-project", "profiles/card-1/portfolio/old.webp", "/api/media/profiles/card-1/portfolio/old.webp", "Old image", 0, '{"x":50,"y":50,"zoom":1}', "legacy-remove-image", "legacy-project", "profiles/card-1/portfolio/remove.webp", "/api/media/profiles/card-1/portfolio/remove.webp", "Remove image", 1, '{"x":50,"y":50,"zoom":1}', "delete-image", "delete-project", "profiles/card-1/portfolio/delete.webp", "/api/media/profiles/card-1/portfolio/delete.webp", "Delete image", 0, '{"x":50,"y":50,"zoom":1}');
  const database = {
    prepare(query: string) {
      let values: unknown[] = [];
      return {
        bind(...args: unknown[]) { values = args; return this; },
        run() { try { const result = sqlite.prepare(query).run(...values as never[]); return { meta: { changes: Number(result.changes) } }; } catch (error) { throw new Error(`${query} | ${String(error)}`); } },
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

function profileInput(name: string) {
  return profileFieldsSchema.parse({ name, title: "Maker", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.com" } });
}

function snapshot(projects: unknown[]) { return ownerPortfolioSnapshotSchema.parse(projects); }

test("portfolio snapshot validates project/image payloads and duplicate IDs before commit", () => {
  assert.equal(ownerPortfolioSnapshotSchema.safeParse([validProject]).success, true);
  assert.equal(ownerPortfolioSnapshotSchema.safeParse([{ ...validProject, images: [...validProject.images, ...validProject.images] }]).success, false);
  assert.equal(ownerPortfolioSnapshotSchema.safeParse(Array.from({ length: 31 }, (_, index) => ({ ...validProject, id: `draft-${index}`, images: [] }))).success, false);
  assert.equal(ownerPortfolioSnapshotSchema.safeParse([{ ...validProject, externalUrl: "javascript:alert(1)" }]).success, false);
});

test("editor stages portfolio media and sends one complete snapshot with the profile version", () => {
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /uploadMedia\(pendingFile, "portfolio"/);
  assert.match(dashboard, /portfolioSnapshot\.push/);
  assert.match(dashboard, /portfolio: portfolioSnapshot/);
  assert.match(dashboard, /expectedUpdatedAt: profileVersion\.current/);
  assert.match(dashboard, /id: createDraftPortfolioImageId\(\)/);
  assert.match(dashboard, /sortOrder: imageOffset \+ index/);
  assert.doesNotMatch(dashboard, /fetch\(`\/api\/profiles\/\$\{encodeURIComponent\(profileId\)\}\/portfolio`/);
});

test("portfolio rows and profile/social rows commit in one guarded D1 batch", () => {
  const profiles = readFileSync(new URL("../src/lib/db/profiles.ts", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  assert.match(profiles, /results = await db\.batch\(statements\)/);
  assert.match(profiles, /optimistic-conflict/);
  assert.match(profiles, /expectedUpdatedAt/);
  assert.match(profiles, /INSERT INTO portfolio_projects/);
  assert.match(profiles, /UPDATE portfolio_project_images/);
  assert.match(profiles, /DELETE FROM portfolio_projects/);
  assert.match(profiles, /INSERT OR IGNORE INTO media_cleanup_queue/);
  assert.match(route, /hasStagedPortfolioMedia/);
  assert.match(route, /console\.error\("\[owner-profile-save\] operation failed"/);
  assert.doesNotMatch(profiles, /console\.error\(/);
  assert.ok(route.indexOf("const result = await saveOwnerProfile(") < route.indexOf("success: true"));
});

test("owner profile failure handler logs sanitized original error, stack, code, and causes", () => {
  const route = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  assert.match(route, /errorMessage:\s*safeError\.message/);
  assert.match(route, /errorStack:\s*safeError\.stack/);
  assert.match(route, /errorCauses:\s*safeError\.causes/);
  assert.match(route, /errorCode:\s*safeError\.code/);
  assert.match(route, /redacted-url/);
  assert.match(route, /redacted-email/);
  assert.match(route, /redacted-token/);
});

test("failed/abandoned staged uploads remain private and can be safely cleaned", () => {
  const upload = readFileSync(new URL("../src/app/api/upload/route.ts", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  const cleanup = readFileSync(new URL("../src/lib/maintenance/scheduled-cleanup.ts", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.match(upload, /registerStagedPortfolioMedia\(session\.cardId, key\)/);
  assert.match(upload, /hasStagedPortfolioMedia\(storageKey, session\.cardId\)/);
  assert.match(route, /hasActiveStagedMedia/);
  assert.match(cleanup, /MEDIA_RETENTION_MS = 24 \* 60 \* 60_000/);
  assert.match(cleanup, /await bucket\.delete\(row\.storage_key\)/);
  assert.match(dashboard, /stagedPortfolioKeys\.map/);
});

test("legacy portfolio data is retained, while direct legacy writes cannot publish outside Save Changes", () => {
  const migration = readFileSync(new URL("../migrations/0011_portfolio_projects.sql", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/profiles/[id]/portfolio/route.ts", import.meta.url), "utf8");
  assert.match(migration, /FROM portfolio_images image/);
  assert.doesNotMatch(migration, /DELETE FROM portfolio_images/);
  assert.match(route, /listPortfolioProjects\(profile\.id\)/);
  assert.match(route, /Portfolio edits must be saved with the owner profile/);
});

test("public profile reads committed image URLs, order, and crop metadata without stale caching", () => {
  const page = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  const profileLoader = readFileSync(new URL("../src/lib/public-profile-page.ts", import.meta.url), "utf8");
  const serializer = readFileSync(new URL("../src/lib/db/public-profile.ts", import.meta.url), "utf8");
  const headers = readFileSync(new URL("../src/lib/security/headers.ts", import.meta.url), "utf8");
  const portfolioGrid = readFileSync(new URL("../src/components/profile/portfolio-grid.tsx", import.meta.url), "utf8");
  assert.match(page, /dynamic = "force-dynamic"/);
  assert.match(profileLoader, /adjustment: image\.adjustment/);
  assert.match(page, /<ProfileHeader profile=\{profile\}/);
  assert.match(serializer, /sortOrder, adjustment/);
  assert.match(serializer, /externalUrl: project\.externalUrl/);
  assert.match(portfolioGrid, /href=\{project\.externalUrl\}/);
  assert.match(portfolioGrid, /target="_blank" rel="noopener noreferrer"/);
  assert.match(headers, /"Cache-Control": "no-store, max-age=0"/);
});

test("profile and portfolio add/edit/delete/reorder commit together and preserve existing IDs", async () => {
  const { sqlite, database } = makeDatabase();
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?, ?)").run("profiles/card-1/portfolio/new.webp", "card-1");
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?, ?)").run("profiles/card-1/portfolio/new-second.webp", "card-1");
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?, ?)").run("profiles/card-1/portfolio/replacement.webp", "card-1");
  const projects = snapshot([
    { id: "legacy-project", title: "Edited legacy", category: "Branding", description: "Edited", projectDate: "", externalUrl: "", featured: true, sortOrder: 1, images: [{ id: "legacy-image", storageKey: "profiles/card-1/portfolio/replacement.webp", imageUrl: "/api/media/profiles/card-1/portfolio/replacement.webp", altText: "Replaced image", sortOrder: 0, adjustment: { x: 45, y: 55, zoom: 1.2 } }] },
    { ...validProject, id: "draft-project-2", sortOrder: 0, images: [{ ...validProject.images[0], id: "draft-image-2", storageKey: "profiles/card-1/portfolio/new.webp", imageUrl: "/api/media/profiles/card-1/portfolio/new.webp" }, { ...validProject.images[0], id: "draft-image-3", sortOrder: 1, storageKey: "profiles/card-1/portfolio/new-second.webp", imageUrl: "/api/media/profiles/card-1/portfolio/new-second.webp" }] },
  ]);
  const professionCover = { mode: "animated-profession", profession: "civil-engineer", label: "Structural Engineer", accentColor: "#42A1BC", animationEnabled: true } as const;
  const updatedProfile = profileFieldsSchema.parse({ ...profileInput("New Name"), profilePhotoStyle: "rounded-square", profileImageAdjustment: { x: 22, y: 68, zoom: 1.8 }, professionCover });
  const result = await saveOwnerProfile("card-1", updatedProfile, [], "owner-session", database, { portfolio: projects, expectedUpdatedAt: "2020-01-01T00:00:00.000Z" });
  assert.equal(result.profile.name, "New Name");
  assert.equal(result.profile.profilePhotoStyle, "rounded-square");
  assert.deepEqual(result.profile.professionCover, professionCover);
  assert.deepEqual(result.profile.profileImageAdjustment, { x: 22, y: 68, zoom: 1.8 });
  assert.deepEqual(result.portfolio.map((project) => project.title), ["New work", "Edited legacy"]);
  assert.deepEqual(result.portfolio[0].images.map((image) => image.sortOrder), [0, 1]);
  assert.deepEqual(result.portfolio[0].images.map((image) => image.storageKey), ["profiles/card-1/portfolio/new.webp", "profiles/card-1/portfolio/new-second.webp"]);
  assert.equal(result.portfolio[1].id, "legacy-project");
  assert.equal(result.portfolio[1].images[0].id, "legacy-image");
  assert.equal(result.portfolio[1].images[0].adjustment.zoom, 1.2);
  assert.equal(result.portfolio[1].images[0].storageKey, "profiles/card-1/portfolio/replacement.webp");
  assert.equal(result.portfolio[1].images.length, 1);
  assert.equal(result.removedMediaKeys.includes("profiles/card-1/portfolio/old.webp"), true);
  assert.equal(result.removedMediaKeys.includes("profiles/card-1/portfolio/remove.webp"), true);
  assert.equal(result.removedMediaKeys.includes("profiles/card-1/portfolio/delete.webp"), true);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM staged_portfolio_media").get()?.count, 0);
});

test("project saves accept every editor social, including empty disabled entries", async () => {
  const { sqlite, database } = makeDatabase();
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?, ?)").run("profiles/card-1/portfolio/url-image.webp", "card-1");
  const { SOCIAL_PLATFORMS } = await import("../src/types/social.ts");
  const socials = SOCIAL_PLATFORMS.map((platform) => ({ platform, url: "", enabled: false }));
  socials[1] = { platform: SOCIAL_PLATFORMS[1], url: "https://instagram.com/example", enabled: true };
  const project = snapshot([{ ...validProject, externalUrl: "https://example.com/project", images: [{ ...validProject.images[0], storageKey: "profiles/card-1/portfolio/url-image.webp", imageUrl: "/api/media/profiles/card-1/portfolio/url-image.webp" }] }]);
  const result = await saveOwnerProfile("card-1", profileInput("URL project"), socials as never, "owner-session", database, { portfolio: project, expectedUpdatedAt: "2020-01-01T00:00:00.000Z" });
  assert.equal(result.portfolio[0].externalUrl, "https://example.com/project");
  assert.equal(result.portfolio[0].images[0].storageKey, "profiles/card-1/portfolio/url-image.webp");
  assert.equal(result.socialLinks.length, SOCIAL_PLATFORMS.length);
  assert.equal(result.socialLinks.find((social) => social.platform === "instagram")?.url, "https://instagram.com/example");
  assert.equal(result.socialLinks.filter((social) => social.url === "").length, SOCIAL_PLATFORMS.length - 1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM portfolio_project_images").get()?.count, 1);
});

test("new project image IDs stay staged so the owner profile can commit their uploaded media", async () => {
  const editor = readFileSync(new URL("../src/components/editor/portfolio-editor.tsx", import.meta.url), "utf8");
  assert.match(editor, /id:\s*createDraftPortfolioImageId\(\)/);
  const { sqlite, database } = makeDatabase();
  const storageKey = "profiles/card-1/portfolio/new-project.webp";
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?, ?)").run(storageKey, "card-1");
  const projectId = "draft-project-7f21";
  const oldEditorImageId = `${projectId}-image-0`;
  const project = {
    id: projectId,
    title: "New portfolio project",
    category: "Design",
    description: "Created with an uploaded image.",
    projectDate: "",
    externalUrl: "https://example.com/project",
    featured: false,
    sortOrder: 0,
    images: [{ id: oldEditorImageId, storageKey, imageUrl: `/api/media/${storageKey}`, altText: "Project preview", sortOrder: 0, adjustment: { x: 50, y: 50, zoom: 1 } }],
  };

  await assert.rejects(
    saveOwnerProfile("card-1", profileInput("Should remain unchanged"), [], "owner-session", database, { portfolio: snapshot([project]), expectedUpdatedAt: "2020-01-01T00:00:00.000Z" }),
    { message: "Portfolio image does not belong to this profile." },
  );
  assert.equal(sqlite.prepare("SELECT name FROM public_profiles WHERE card_id='card-1'").get()?.name, "Old Name");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM portfolio_project_images").get()?.count, 3);

  project.images[0].id = createDraftPortfolioImageId();
  const existingProjects = [
    { id: "legacy-project", title: "Legacy", category: "General", description: "", projectDate: "", externalUrl: "", featured: false, sortOrder: 0, images: [{ id: "legacy-image", storageKey: "profiles/card-1/portfolio/old.webp", imageUrl: "/api/media/profiles/card-1/portfolio/old.webp", altText: "Old image", sortOrder: 0, adjustment: { x: 50, y: 50, zoom: 1 } }, { id: "legacy-remove-image", storageKey: "profiles/card-1/portfolio/remove.webp", imageUrl: "/api/media/profiles/card-1/portfolio/remove.webp", altText: "Remove image", sortOrder: 1, adjustment: { x: 50, y: 50, zoom: 1 } }] },
    { id: "delete-project", title: "Delete me", category: "General", description: "", projectDate: "", externalUrl: "", featured: false, sortOrder: 1, images: [{ id: "delete-image", storageKey: "profiles/card-1/portfolio/delete.webp", imageUrl: "/api/media/profiles/card-1/portfolio/delete.webp", altText: "Delete image", sortOrder: 0, adjustment: { x: 50, y: 50, zoom: 1 } }] },
  ];
  const result = await saveOwnerProfile("card-1", profileInput("New portfolio project"), [], "owner-session", database, { portfolio: snapshot([...existingProjects, project]), expectedUpdatedAt: "2020-01-01T00:00:00.000Z" });
  const savedProject = result.portfolio.find((item) => item.title === "New portfolio project");
  assert.equal(result.profile.name, "New portfolio project");
  assert.ok(savedProject);
  assert.equal(savedProject.description, "Created with an uploaded image.");
  assert.equal(savedProject.externalUrl, "https://example.com/project");
  assert.equal(savedProject.images[0].storageKey, storageKey);
  assert.match(savedProject.images[0].id, /^[0-9a-f-]{36}$/i);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM portfolio_project_images WHERE storage_key=?").get(storageKey)?.count, 1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM portfolio_project_images WHERE id IN ('legacy-image','legacy-remove-image','delete-image')").get()?.count, 3);
});

test("legacy profile cover settings remain unset until an owner explicitly chooses a mode", async () => {
  const { database } = makeDatabase();
  const result = await saveOwnerProfile("card-1", profileInput("Legacy owner"), [], "owner-session", database);
  assert.equal(result.profile.professionCover, null);
  assert.equal(result.profile.coverImageUrl, null);
});

test("section config and content save atomically with the profile and survive legacy-shaped updates", async () => {
  const { database } = makeDatabase();
  const config = createDefaultSectionConfig();
  config.sections = config.sections.map((section) => section.id === "skills" ? { ...section, enabled: false, title: "My skills" } : section);
  const sectionContent = { ...createEmptySectionContent(), experience: [{ id: "exp-one", position: "Lead", company: "Studio", startDate: "2020-01", endDate: null, current: true, description: "Team lead." }] };
  const configuredProfile = profileFieldsSchema.parse({ ...profileInput("Section owner"), sectionsConfig: config, sectionContent });
  const first = await saveOwnerProfile("card-1", configuredProfile, [], "owner-session", database);
  assert.deepEqual(first.profile.sectionsConfig.sections.find((section) => section.id === "skills"), { id: "skills", type: "skills", title: "My skills", icon: "wrench", enabled: false, order: 2 });
  assert.deepEqual(first.profile.sectionContent.experience, sectionContent.experience);
  const next = await saveOwnerProfile("card-1", profileInput("Section owner edited"), [], "owner-session", database);
  assert.deepEqual(next.profile.sectionsConfig, first.profile.sectionsConfig);
  assert.deepEqual(next.profile.sectionContent, first.profile.sectionContent);
});

test("all built-in and custom content sections round-trip through the migration-backed owner save and public serializer", async () => {
  const { sqlite, database } = makeDatabase();
  const customId = "custom-ContentAudit01";
  const sectionsConfig = {
    ...createDefaultSectionConfig(),
    sections: [...createDefaultSectionConfig().sections, { id: customId, type: "custom" as const, title: "Studio Notes", icon: "star" as const, enabled: true, order: createDefaultSectionConfig().sections.length }],
  };
  const sectionContent = {
    ...createEmptySectionContent(),
    experience: [{ id: "exp-audit-one", position: "Lead Designer", company: "Studio", startDate: "2020-02", endDate: null, current: true, description: "Leads the design team." }],
    education: [{ id: "edu-audit-one", school: "City University", program: "Design", startDate: "2015-01", endDate: "2019-12", description: "Graduated with honors." }],
    highlights: [{ id: "high-audit-one", title: "Featured work", description: "Published work sample.", url: "https://example.com/work" }],
    achievements: [{ id: "ach-audit-one", title: "Design award", description: "Regional recognition.", date: "2024-05-06", url: "https://example.com/award" }],
    testimonials: [{ id: "test-audit-one", name: "Client", relationship: "Founder", text: "Excellent work from start to finish." }],
    products: [{ id: "product-audit-one", name: "Design template", description: "Editable template.", price: "₱900", url: "https://example.com/product" }],
    businessHours: [{ day: "monday" as const, closed: false, opens: "09:00", closes: "17:00" }, { day: "tuesday" as const, closed: true, opens: null, closes: null }],
    location: { address: "Makati City", mapUrl: "https://maps.example.com/place" },
    gamingIds: [{ id: "game-audit-one", game: "Mobile Legends: Bang Bang", username: "AuditPlays", uid: "123456789 (1234)" }],
    customSections: [{ id: customId, text: "Selected work and process.", links: [{ label: "Read the notes", url: "https://example.com/notes" }] }],
  };
  const profile = profileFieldsSchema.parse({
    ...profileInput("Content audit owner"),
    bio: "An owner introduction.",
    sectionsConfig,
    sectionContent,
    skills: [{ name: "Brand design", specialization: "Identity", proficiency: "expert" }],
    certifications: [{ title: "Design certificate", issuer: "Institute", year: 2024 }],
    businessName: "Audit Studio",
    businessDescription: "A studio profile.",
    businessLogoUrl: "/api/media/profiles/card-1/business-logo/logo.png",
    businessWebsite: "https://example.com/studio",
    businessServices: [{ title: "Brand identity", description: "Identity systems", price: "From ₱500" }],
    businessLinks: [{ label: "Online store", url: "https://example.com/store" }],
    resume: { storageKey: `profiles/card-1/resume/${"a".repeat(64)}.pdf`, fileName: "owner.pdf", title: "Résumé", isPublic: true },
    cta: { label: "Book a call", url: "https://example.com/book" },
  });
  const portfolio = snapshot([{ id: "draft-project-content-audit", title: "Audit project", category: "Design", description: "Project section content", projectDate: "", externalUrl: "https://example.com/project", featured: false, sortOrder: 0, images: [] }]);
  sqlite.prepare("INSERT INTO staged_media (storage_key,card_id,media_kind) VALUES (?,?,?),(?,?,?)").run(profile.businessLogoUrl!.replace("/api/media/", ""), "card-1", "business-logo", profile.resume!.storageKey, "card-1", "resume");
  const { SOCIAL_PLATFORMS } = await import("../src/types/social.ts");
  const socialLinks = SOCIAL_PLATFORMS.map((platform) => ({ platform, url: "", enabled: false }));

  const saved = await saveOwnerProfile("card-1", profile, socialLinks as never, "owner-session", database, { portfolio, expectedUpdatedAt: "2020-01-01T00:00:00.000Z" });
  const persisted = await getProfileByCardId("card-1", database);
  assert.ok(persisted);
  assert.deepEqual(persisted.sectionsConfig, sectionsConfig);
  assert.deepEqual(persisted.sectionContent, sectionContent);
  assert.deepEqual(persisted.skills, profile.skills);
  assert.deepEqual(persisted.certifications, profile.certifications);
  assert.deepEqual(persisted.businessServices, profile.businessServices);
  assert.deepEqual(persisted.businessLinks, profile.businessLinks);
  assert.deepEqual(persisted.resume, profile.resume);
  assert.equal(persisted.ctaLabel, "Book a call");
  assert.equal(persisted.ctaUrl, "https://example.com/book");
  assert.equal(saved.socialLinks.length, SOCIAL_PLATFORMS.length);

  const publicView = serializeLivePublicProfile({ profile: persisted, socialLinks: saved.socialLinks, portfolio: saved.portfolio });
  assert.deepEqual(publicView.profile.sectionsConfig?.sections.map((section) => section.id), sectionsConfig.sections.filter((section) => section.id !== "gallery" && section.id !== "reviews").map((section) => section.id));
  assert.deepEqual(publicView.profile.sectionContent, sectionContent);
  assert.equal(publicView.profile.bio, "An owner introduction.");
  assert.equal(publicView.portfolio[0].externalUrl, "https://example.com/project");
  assert.equal(publicView.profile.businessLogoUrl, "/api/media/profiles/card-1/business-logo/logo.png");
  assert.equal(publicView.profile.resume?.isPublic, true);
  assert.equal(sqlite.prepare("SELECT section_content_json FROM public_profiles WHERE card_id='card-1'").get()?.section_content_json, JSON.stringify(sectionContent));

  const hiddenConfig = { ...sectionsConfig, sections: sectionsConfig.sections.map((section) => section.id === "location" ? { ...section, enabled: false } : section) };
  const updatedProfile = profileFieldsSchema.parse({ ...profile, sectionsConfig: hiddenConfig });
  const savedProject = saved.portfolio[0];
  const savedPortfolio = snapshot([{ id: savedProject.id, title: savedProject.title, category: savedProject.category, description: savedProject.description, projectDate: savedProject.projectDate ?? "", externalUrl: savedProject.externalUrl ?? "", featured: savedProject.featured, sortOrder: savedProject.sortOrder, images: [] }]);
  await saveOwnerProfile("card-1", updatedProfile, socialLinks as never, "owner-session", database, { portfolio: savedPortfolio, expectedUpdatedAt: saved.profile.updatedAt });
  const hiddenPersisted = await getProfileByCardId("card-1", database);
  assert.ok(hiddenPersisted);
  assert.deepEqual(hiddenPersisted.sectionContent.location, sectionContent.location);
  const hiddenPublic = serializeLivePublicProfile({ profile: hiddenPersisted, socialLinks: saved.socialLinks, portfolio: saved.portfolio });
  assert.equal(hiddenPublic.profile.sectionsConfig?.sections.some((section) => section.id === "location"), false);
  assert.equal(hiddenPublic.profile.sectionContent?.location, null);
});

test("failed D1 snapshot rolls profile and published portfolio back unchanged", async () => {
  const { sqlite, database } = makeDatabase();
  const before = sqlite.prepare("SELECT name FROM public_profiles WHERE card_id='card-1'").get();
  await assert.rejects(saveOwnerProfile("card-1", profileInput("Should not publish"), [], "owner-session", database, { portfolio: snapshot([{ ...validProject, id: "draft-project-failed", images: [{ ...validProject.images[0], storageKey: "profiles/card-1/portfolio/missing.webp", imageUrl: "/api/media/profiles/card-1/portfolio/missing.webp" }] }]), expectedUpdatedAt: "2020-01-01T00:00:00.000Z" }));
  assert.deepEqual(sqlite.prepare("SELECT name FROM public_profiles WHERE card_id='card-1'").get(), before);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM portfolio_projects").get()?.count, 2);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM portfolio_project_images").get()?.count, 3);
});

test("migration-backed cleanup removes only uncommitted staged media and preserves committed references", async () => {
  const { sqlite, database } = makeDatabase();
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?, ?)").run("profiles/card-1/portfolio/old.webp", "card-1");
  sqlite.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?, ?)").run("profiles/card-1/portfolio/unused.webp", "card-1");
  assert.equal(await removeUncommittedStagedPortfolioMedia("profiles/card-1/portfolio/old.webp", "card-1", database), false);
  assert.equal(await removeUncommittedStagedPortfolioMedia("profiles/card-1/portfolio/unused.webp", "card-1", database), true);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM portfolio_project_images WHERE storage_key='profiles/card-1/portfolio/old.webp'").get()?.count, 1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM staged_portfolio_media WHERE storage_key='profiles/card-1/portfolio/unused.webp'").get()?.count, 0);
});

test("stale concurrent save is rejected and cannot overwrite the committed snapshot", async () => {
  const { sqlite, database } = makeDatabase();
  const expectedUpdatedAt = "2020-01-01T00:00:00.000Z";
  const noChanges = snapshot([
    { id: "legacy-project", title: "Legacy", category: "General", description: "", projectDate: "", externalUrl: "", featured: false, sortOrder: 0, images: [{ id: "legacy-image", storageKey: "profiles/card-1/portfolio/old.webp", imageUrl: "/api/media/profiles/card-1/portfolio/old.webp", altText: "Old image", sortOrder: 0, adjustment: { x: 50, y: 50, zoom: 1 } }] },
    { id: "delete-project", title: "Delete me", category: "General", description: "", projectDate: "", externalUrl: "", featured: false, sortOrder: 1, images: [{ id: "delete-image", storageKey: "profiles/card-1/portfolio/delete.webp", imageUrl: "/api/media/profiles/card-1/portfolio/delete.webp", altText: "Delete image", sortOrder: 0, adjustment: { x: 50, y: 50, zoom: 1 } }] },
  ]);
  await saveOwnerProfile("card-1", profileInput("First save"), [], "owner-session", database, { portfolio: noChanges, expectedUpdatedAt });
  await assert.rejects(saveOwnerProfile("card-1", profileInput("Stale overwrite"), [], "owner-session", database, { portfolio: noChanges, expectedUpdatedAt }), /changed in another session/);
  assert.equal(sqlite.prepare("SELECT name FROM public_profiles WHERE card_id='card-1'").get()?.name, "First save");
});
