import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { portfolioMetadataSchema, portfolioProjectSchema, portfolioLimits } from "../src/lib/validation/upload.ts";
import { parseMediaKey } from "../src/lib/storage/r2.ts";
import { portfolioImages, primaryPortfolioImage, splitFeaturedPortfolioItems } from "../src/types/portfolio.ts";

test("portfolio metadata rejects unsafe or incomplete records", () => {
  assert.equal(portfolioMetadataSchema.safeParse({ storageKey: "", title: "", altText: "", sortOrder: -1 }).success, false);
  assert.equal(portfolioMetadataSchema.safeParse({ storageKey: "profiles/a.jpg", title: "Portrait", altText: "Portrait of the owner", sortOrder: 0 }).success, true);
});

test("portfolio project validation accepts supported metadata and rejects unsafe links", () => {
  assert.equal(portfolioProjectSchema.safeParse({ title: "Riverside Identity", category: "Branding", description: "A complete identity system.", projectDate: "2026-03-15", externalUrl: "https://example.com/work", featured: true, sortOrder: 0 }).success, true);
  assert.equal(portfolioProjectSchema.safeParse({ title: "Unsafe", category: "General", description: "", projectDate: "", externalUrl: "javascript:alert(1)", featured: false, sortOrder: 0 }).success, false);
  assert.equal(portfolioProjectSchema.safeParse({ title: "", category: "General", description: "", projectDate: "", externalUrl: "", featured: false, sortOrder: 0 }).success, false);
  assert.deepEqual(portfolioLimits, { maxProjects: 30, maxImagesPerProject: 8, maxImageBytes: 8 * 1024 * 1024 });
});

test("portfolio project image helpers preserve multi-image order and legacy primary images", () => {
  const project = { id: "project-1", title: "Project", images: [{ id: "image-2", imageUrl: "/api/media/two", sortOrder: 1 }, { id: "image-1", imageUrl: "/api/media/one", sortOrder: 0 }] };
  assert.equal(portfolioImages(project)[0].id, "image-2");
  assert.equal(primaryPortfolioImage(project)?.id, "image-1");
  assert.equal(primaryPortfolioImage({ id: "legacy", title: "Legacy", imageUrl: "/api/media/legacy" })?.imageUrl, "/api/media/legacy");
});

test("portfolio migration preserves legacy rows while introducing project and image tables", () => {
  const migration = readFileSync(new URL("../migrations/0011_portfolio_projects.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS portfolio_projects/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS portfolio_project_images/);
  assert.match(migration, /FROM portfolio_images image/);
  assert.doesNotMatch(migration, /DELETE FROM portfolio_images/);
});

test("media keys remain constrained to a profile-owned portfolio namespace", () => {
  assert.deepEqual(parseMediaKey("profiles/card-1/portfolio/image.webp"), { cardId: "card-1", kind: "portfolio" });
  assert.equal(parseMediaKey("profiles/card-1/profile/image.webp")?.kind, "profile");
  assert.equal(parseMediaKey("profiles/card-1/portfolio/../image.webp"), null);
});

test("portfolio write routes cannot publish outside the owner profile save", () => {
  const route = readFileSync(new URL("../src/app/api/profiles/[id]/portfolio/route.ts", import.meta.url), "utf8");
  const upload = readFileSync(new URL("../src/app/api/upload/route.ts", import.meta.url), "utf8");
  assert.match(route, /Portfolio edits must be saved with the owner profile/);
  assert.match(route, /listPortfolioProjects\(profile\.id\)/);
  assert.match(upload, /registerStagedPortfolioMedia\(session\.cardId, key\)/);
  assert.match(upload, /hasStagedPortfolioMedia\(storageKey, session\.cardId\)/);
  assert.match(upload, /Published portfolio media can only be removed by a committed portfolio save/);
});


test("owner portfolio editor reuses existing fields and owner-authorized project persistence for highlights", () => {
  const editor = readFileSync(new URL("../src/components/editor/portfolio-editor.tsx", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/profiles/[id]/portfolio/route.ts", import.meta.url), "utf8");
  assert.match(editor, /Work or highlight title/);
  assert.match(editor, /Category or type/);
  assert.match(editor, /achievement, milestone/);
  assert.match(dashboard, /portfolioSnapshot\.push/);
  assert.match(dashboard, /portfolio: portfolioSnapshot/);
  assert.doesNotMatch(dashboard, /fetch\(`\/api\/profiles\/\$\{encodeURIComponent\(profileId\)\}\/portfolio`/);
  for (const field of ["category", "description", "projectDate", "externalUrl", "featured"]) assert.match(dashboard, new RegExp(`${field}:`));
  assert.match(dashboard, /uploadMedia\(pendingFile, "portfolio"/);
  assert.match(route, /Portfolio edits must be saved with the owner profile/);
});

test("featured projects are excluded from the remaining project list and duplicate IDs are shown once", () => {
  const groups = splitFeaturedPortfolioItems([
    { id: "featured-1", title: "Featured", featured: true },
    { id: "regular-1", title: "Regular", featured: false },
    { id: "featured-1", title: "Duplicate featured entry", featured: true },
  ]);
  assert.deepEqual(groups.featured.map((item) => item.id), ["featured-1"]);
  assert.deepEqual(groups.remaining.map((item) => item.id), ["regular-1"]);
});
