import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createResumeKey, parseMediaKey } from "../src/lib/storage/r2.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { EDITOR_SECTIONS } from "../src/components/owner/owner-types.ts";

test("résumé keys are cryptographically random, unique, and parse only as PDF keys", () => {
  const first = createResumeKey("card_123");
  const second = createResumeKey("card_123");
  assert.notEqual(first, second);
  assert.match(first, /^profiles\/card_123\/resume\/[a-f0-9]{64}\.pdf$/);
  assert.deepEqual(parseMediaKey(first), { cardId: "card_123", kind: "resume" });
  assert.equal(parseMediaKey("profiles/card_123/resume/easy-to-guess.pdf"), null);
  assert.equal(parseMediaKey("profiles/card_123/resume/" + "a".repeat(64) + ".jpg"), null);
});

test("résumé metadata supports private, public, replacement, and removal states", () => {
  const base = { name: "Owner", title: "Designer", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.com" } };
  assert.equal(profileFieldsSchema.parse(base).resume, null);
  const storageKey = createResumeKey("card_123");
  const saved = profileFieldsSchema.parse({ ...base, resume: { storageKey, fileName: "Owner CV.pdf", title: "Designer CV", isPublic: false } });
  assert.equal(saved.resume?.isPublic, false);
  assert.equal(profileFieldsSchema.parse({ ...base, resume: { ...saved.resume, isPublic: true } }).resume?.isPublic, true);
  assert.equal(profileFieldsSchema.safeParse({ ...base, resume: { ...saved.resume, storageKey: "profiles/card_123/resume/not-secret.pdf" } }).success, false);
});

test("CV / Résumé opens as its own owner editor destination", () => {
  assert.ok(EDITOR_SECTIONS.some((section) => section.id === "content" && section.label === "Content"));
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /case "resume-cv": return <ResumeEditor/);
  assert.match(dashboard, /case "resume-cv": return <ResumeEditor/);
  assert.match(dashboard, /pendingResumeFile !== undefined/);
  assert.match(dashboard, /uploadMedia\(pendingResumeFile, "resume"\)/);
  assert.match(dashboard, /resume: nextResume/);
});

test("PDF upload requires owner auth, MIME, signature and size, and remains staged", () => {
  const upload = readFileSync(new URL("../src/app/api/upload/route.ts", import.meta.url), "utf8");
  assert.match(upload, /requireOwnerRequest\(request\)/);
  assert.match(upload, /file\.type !== "application\/pdf"/);
  assert.match(upload, /RESUME_MAX_BYTES = 10 \* 1024 \* 1024/);
  assert.match(upload, /!== "%PDF-"/);
  assert.match(upload, /createResumeKey\(session\.cardId\)/);
  assert.match(upload, /storageKey, fileName:/);
});

test("public resume route hides disabled and uncommitted documents and disables caching", () => {
  const route = readFileSync(new URL("../src/app/api/resume/[...key]/route.ts", import.meta.url), "utf8");
  const imageRoute = readFileSync(new URL("../src/app/api/media/[...key]/route.ts", import.meta.url), "utf8");
  const publicComponent = readFileSync(new URL("../src/components/profile/profile-resume.tsx", import.meta.url), "utf8");
  const serializer = readFileSync(new URL("../src/lib/db/public-profile.ts", import.meta.url), "utf8");
  assert.match(route, /if \(!profile\.resume\.isPublic \|\| !isProfileSectionEnabled\(profile, "resume-cv"\)\)/);
  assert.match(route, /requireOwnerRequest\(request, profile\.cardId\)/);
  assert.match(route, /private, no-store/);
  assert.match(route, /application\/pdf/);
  assert.match(route, /Content-Disposition/);
  assert.match(imageRoute, /parsed\.kind === "resume"/);
  assert.match(publicComponent, /if \(!resume\?\.isPublic\) return null/);
  assert.match(serializer, /fileName: value\.profile\.resume\.fileName/);
  assert.doesNotMatch(serializer, /storageKey: value\.profile\.resume\.storageKey/);
});

test("replacement and removal delete old R2 object only after profile commit", () => {
  const route = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  const staged = readFileSync(new URL("../src/app/api/resume/staged/route.ts", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../migrations/0017_profile_resume.sql", import.meta.url), "utf8");
  const profiles = readFileSync(new URL("../src/lib/db/profiles.ts", import.meta.url), "utf8");
  assert.ok(route.indexOf("saveOwnerProfile(") < route.indexOf("deleteMediaObject(before.resume.storageKey)"));
  assert.match(profiles, /resume_storage_key = \?\d+/);
  assert.match(profiles, /resume_file_name = \?\d+/);
  assert.match(profiles, /resume_is_public = \?\d+/);
  assert.match(staged, /requireOwnerRequest\(request\)/);
  assert.match(staged, /profile\?\.resume\?\.storageKey === storageKey/);
  assert.match(staged, /readBoundedJson\(request, 2_048\)/);
  assert.match(migration, /ALTER TABLE public_profiles ADD COLUMN resume_storage_key TEXT/);
  assert.match(migration, /resume_is_public INTEGER NOT NULL DEFAULT 0/);
  assert.doesNotMatch(migration, /DROP TABLE|DELETE FROM|DROP COLUMN/i);
});

