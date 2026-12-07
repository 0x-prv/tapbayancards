import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ownerClaimSchema } from "../src/lib/validation/owner.ts";
import { professionCoverSchema, profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { DEFAULT_NEW_PROFESSION_COVER, PROFESSION_COVERS, getProfessionCoverLabel, normalizeAccentColor } from "../src/types/profession-cover.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "../src/types/profile-sections.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const minimalProfile = { name: "Alex Rivera", title: "Designer", business: "Rivera Studio", bio: "", industry: "default", contact: { phone: "+639171234567", email: "alex@example.com" } };

test("profession cover allowlists, custom labels, accent colors, and backward-compatible defaults validate", () => {
  for (const profession of PROFESSION_COVERS) {
    assert.equal(professionCoverSchema.parse({ ...DEFAULT_NEW_PROFESSION_COVER, profession: profession.id }).profession, profession.id);
  }
  for (const mode of ["animated-profession", "static-profession", "custom-photo", "no-cover"]) {
    assert.equal(professionCoverSchema.parse({ ...DEFAULT_NEW_PROFESSION_COVER, mode }).mode, mode);
  }
  assert.equal(professionCoverSchema.safeParse({ ...DEFAULT_NEW_PROFESSION_COVER, profession: "unknown" }).success, false);
  assert.equal(professionCoverSchema.safeParse({ ...DEFAULT_NEW_PROFESSION_COVER, mode: "video" }).success, false);
  assert.equal(professionCoverSchema.safeParse({ ...DEFAULT_NEW_PROFESSION_COVER, label: "x".repeat(81) }).success, false);
  assert.equal(professionCoverSchema.safeParse({ ...DEFAULT_NEW_PROFESSION_COVER, accentColor: "red; background:url(x)" }).success, false);
  assert.equal(professionCoverSchema.safeParse({ ...DEFAULT_NEW_PROFESSION_COVER, accentColor: "#fff" }).success, false);
  assert.equal(normalizeAccentColor("#ab12EF"), "#AB12EF");
  assert.equal(normalizeAccentColor("url(javascript:alert(1))"), null);
  assert.equal(profileFieldsSchema.parse(minimalProfile).professionCover, undefined);
  assert.deepEqual(ownerClaimSchema.parse({ cardId: "card-123", secret: "x".repeat(48), confirmPossession: true, profile: minimalProfile, socialLinks: [] }).profile.professionCover, DEFAULT_NEW_PROFESSION_COVER);
  assert.equal(getProfessionCoverLabel({ ...DEFAULT_NEW_PROFESSION_COVER, label: "  " }), "General Professional");
});

test("public serialization exposes only validated cover settings and keeps crop/photo configuration", () => {
  const profile = {
    id: "profile-row-id", cardId: "private-card-id", slug: "alex", name: "Alex", title: "Designer", business: "Studio", bio: "", phone: "123", email: "alex@example.com", industry: "default",
    profileImageUrl: "/photo.webp", profileImageAdjustment: { x: 40, y: 62, zoom: 1.4 }, profilePhotoStyle: "rounded-square" as const,
    coverImageUrl: "/cover.webp", coverImageAdjustment: { x: 52, y: 45, zoom: 1.2 }, professionCover: { ...DEFAULT_NEW_PROFESSION_COVER, accentColor: "#12abef", storageKey: "private/key" }, appearanceMode: "dark" as const,
    ctaLabel: null, ctaUrl: null, sectionsConfig: createDefaultSectionConfig(), sectionContent: createEmptySectionContent(), skills: [], certifications: [], businessName: "", businessDescription: "", businessLogoUrl: null, businessWebsite: null, businessServices: [], businessLinks: [], resume: { storageKey: "private/resume", fileName: "cv.pdf", title: "CV", isPublic: false }, createdAt: "now", updatedAt: "now",
  };
  const result = serializeLivePublicProfile({ profile, socialLinks: [], portfolio: [] });
  assert.equal(result.profile.professionCover?.accentColor, "#12ABEF");
  assert.equal(result.profile.profilePhotoStyle, "rounded-square");
  assert.deepEqual(result.profile.profileImageAdjustment, { x: 40, y: 62, zoom: 1.4 });
  assert.equal("cardId" in result.profile, false);
  assert.equal("resume" in result.profile && result.profile.resume, null);
  assert.equal("storageKey" in (result.profile.professionCover ?? {}), false);
});

test("cover modes preserve the existing custom photo path and owner authorization", () => {
  const route = source("../src/app/api/owner/profile/route.ts");
  const editor = source("../src/components/editor/appearance-editor.tsx");
  const header = source("../src/components/profile/profile-header.tsx");
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  assert.match(route, /ownerProfileUpdateSchema\.safeParse/);
  assert.match(route, /requireOwnerRequest\(request, parsed\.data\.cardId\)/);
  assert.match(editor, /CoverImageUpload[\s\S]*showPhotoCover/);
  assert.match(editor, /professionCover === null \|\| cover\.mode === "custom-photo"/);
  assert.match(editor, /ProfessionCoverPicker/);
  assert.doesNotMatch(editor, /IndustrySelector|industry wallpaper|background-heading/);
  assert.match(header, /profile\.professionCover\?\.mode === "no-cover"/);
  assert.match(header, /ProfileCoverImage customImageUrl=\{profile\.coverImageUrl\}/);
  assert.doesNotMatch(header, /theme\.backgroundImage|fallbackBackgroundImage|industryImageUrl/);
  assert.doesNotMatch(dashboard, /LiveCardPreview|Live preview/);
  assert.match(dashboard, /professionCover: draft\.professionCover/);
  assert.match(dashboard, /onProfessionCoverChange=/);
});

test("profession workflows use CSS path motion, pause and resume with visibility, and respect reduced motion", () => {
  const library = source("../src/components/profile/profession-covers/profession-illustrations.tsx");
  const cover = source("../src/components/profile/profession-covers/profession-cover.tsx");
  const picker = source("../src/components/profile/profession-covers/profession-cover-picker.tsx");
  const css = source("../src/styles/themes.css");
  assert.equal((library.match(/export function \w+CoverIllustration/g) ?? []).length, 12);
  assert.match(library, /freelancer: \{ center: icons\.laptop, stages: \[\{ label: "Clients"[\s\S]*\{ label: "Projects"[\s\S]*\{ label: "Tasks"[\s\S]*\{ label: "Delivery"/);
  assert.match(library, /developer: \{ center: icons\.code/);
  assert.match(library, /"civil-engineer": \{ center: icons\.building/);
  assert.match(library, /pathLength=\{1\}/);
  assert.match(library, /className="profession-flow-dot"/);
  assert.doesNotMatch(library, /animateMotion|<animate/);
  assert.doesNotMatch(library, /\sid=/);
  assert.match(cover, /IntersectionObserver/);
  assert.match(cover, /document\.visibilityState/);
  assert.match(cover, /prefers-reduced-motion/);
  assert.match(cover, /data-motion=\{requested && motionRunning \? "running" : "paused"\}/);
  assert.match(picker, /animated=\{false\} compact/);
  assert.match(css, /@keyframes profession-flow/);
  assert.match(css, /@keyframes profession-ring-rotate/);
  assert.match(css, /data-motion="running"[\s\S]*animation-play-state: running/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /background-image: linear-gradient\(to right[\s\S]*background-size: 24px 24px/);
});
