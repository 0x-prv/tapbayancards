import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { calculateProfileStatusExpiry, profileStatusSchema } from "../src/lib/validation/profile.ts";
import { getOwnerProfileValidationDiagnostics, ownerProfileUpdateSchema } from "../src/lib/validation/owner.ts";
import { buildProfileStatusSavePayload, toProfileDraft } from "../src/components/owner/owner-types.ts";
import type { ProfileStatus } from "../src/types/profile.ts";

function profile(profileStatus?: ProfileStatus) {
  return {
    profile: {
      id: "profile-1", cardId: "card-1", slug: "sample", name: "Sample", title: "Designer", business: "Studio", bio: "", phone: "", email: "sample@example.com", industry: "other", profileImageUrl: null,
      profileImageAdjustment: { x: 50, y: 50, zoom: 1 }, profilePhotoStyle: "classic-circle" as const, profilePhotoShape: "circle" as const, profilePhotoSoftFade: false, coverImageUrl: null,
      coverImageAdjustment: { x: 50, y: 50, zoom: 1 }, professionCover: null, sectionsConfig: { version: 1 as const, sections: [] }, sectionContent: { version: 1 as const, experience: [], education: [], highlights: [], achievements: [], testimonials: [], products: [], businessHours: [], location: null, customSections: [] }, appearanceMode: "light" as const,
      skills: [], certifications: [], businessName: "", businessDescription: "", businessLogoUrl: null, businessWebsite: null, businessServices: [], businessLinks: [], resume: null, ctaLabel: null, ctaUrl: null, createdAt: "", updatedAt: "", receivePayments: { enabled: true, methods: [{ method: "gcash" as const, imageUrl: "/api/media/qr", storageKey: "private-key", enabled: true }] }, profileStatus,
    }, socialLinks: [], portfolio: [],
  };
}

const music = { enabled: true, title: "Track title", artist: "Artist", url: "https://open.spotify.com/track/x" };
const status: ProfileStatus = { enabled: true, type: "song-on-repeat", text: "Track title", icon: "headphones", duration: "until-removed", expiresAt: null, changed: false, music };

test("public status serializer preserves Receive Payments and gates status visibility and expiration", () => {
  const active = serializeLivePublicProfile(profile(status));
  assert.equal(active.profile.profileStatus?.type, "song-on-repeat");
  assert.deepEqual(active.profile.profileStatus?.music, music);
  assert.deepEqual(active.profile.receivePayments, { enabled: true, methods: [{ method: "gcash", imageUrl: "/api/media/qr", enabled: true, bankName: undefined }] });
  assert.equal(serializeLivePublicProfile(profile({ ...status, enabled: false })).profile.profileStatus, undefined);
  assert.equal(serializeLivePublicProfile(profile({ ...status, expiresAt: "2000-01-01T00:00:00.000Z" })).profile.profileStatus, undefined);
});

test("status schema validates built-in, custom, music, icon and duration selections", () => {
  const base = { enabled: true, type: "at-work", text: "At work", icon: "briefcase", duration: "24-hours", changed: true, music: { enabled: false, title: "", artist: "", url: "" } };
  assert.equal(profileStatusSchema.safeParse(base).success, true);
  assert.equal(profileStatusSchema.safeParse({ ...base, type: "custom", text: "Currently accepting clients" }).success, true);
  assert.equal(profileStatusSchema.safeParse({ ...base, type: "custom", text: "x".repeat(61) }).success, false);
  assert.equal(profileStatusSchema.safeParse({ ...base, icon: "not-allowed" }).success, false);
  assert.equal(profileStatusSchema.safeParse({ ...base, duration: "two-hours" }).success, false);
  assert.equal(profileStatusSchema.safeParse({ ...status, music: { ...music, url: "https://example.com" } }).success, false);
  const fixed = new Date("2026-11-27T00:00:00.000Z");
  assert.equal(calculateProfileStatusExpiry("1-hour", fixed), "2026-11-27T01:00:00.000Z");
  assert.equal(calculateProfileStatusExpiry("until-removed", fixed), null);
});

test("actual Manage PUT payload rejects client expiry and the normalized owner save payload validates", () => {
  const baseProfile = { name: "Owner A", title: "Designer", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.com" }, appearanceMode: "light", songOnRepeat: music, receivePayments: { enabled: false, methods: [] } };
  const request = (profileStatus: unknown) => ({ cardId: "card-a", expectedUpdatedAt: "2026-11-27T00:00:00.000Z", portfolio: [], profile: { ...baseProfile, profileStatus }, socialLinks: [] });
  const savedStatus: ProfileStatus = { enabled: true, type: "at-work", text: "At work", icon: "briefcase", duration: "24-hours", expiresAt: "2026-11-28T00:00:00.000Z", changed: false, music };
  const rawClientResult = ownerProfileUpdateSchema.safeParse(request(savedStatus));
  assert.equal(rawClientResult.success, false);
  if (!rawClientResult.success) assert.deepEqual(getOwnerProfileValidationDiagnostics(rawClientResult.error), [{ code: "unrecognized_keys", path: "profile.profileStatus.expiresAt" }]);
  const normalizedStatus = buildProfileStatusSavePayload(savedStatus);
  assert.equal("expiresAt" in normalizedStatus, false);
  const normalizedResult = ownerProfileUpdateSchema.safeParse(request(normalizedStatus));
  assert.equal(normalizedResult.success, true);
});

test("owner update validation accepts optional, disabled, clear, renewal, music and all durations", () => {
  const baseProfile = { name: "Owner A", title: "Designer", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.com" }, appearanceMode: "light", songOnRepeat: music, receivePayments: { enabled: false, methods: [] } };
  const durations = ["1-hour", "8-hours", "24-hours", "7-days", "until-removed"] as const;
  const statuses: ProfileStatus[] = [
    { enabled: false, type: null, text: "", icon: "briefcase", duration: "24-hours", expiresAt: null, changed: false, music },
    { enabled: true, type: "at-work", text: "At work", icon: "briefcase", duration: "24-hours", expiresAt: null, changed: true, music },
    { enabled: true, type: "custom", text: "Bookings are open", icon: "heart", duration: "7-days", expiresAt: null, changed: true, music },
    { enabled: true, type: "song-on-repeat", text: music.title, icon: "headphones", duration: "until-removed", expiresAt: null, changed: true, music },
    { enabled: false, type: null, text: "", icon: "briefcase", duration: "24-hours", expiresAt: null, changed: true, music },
    ...durations.map((duration): ProfileStatus => ({ enabled: true, type: "at-work", text: "At work", icon: "briefcase", duration, expiresAt: null, changed: true, music })),
  ];
  for (const status of statuses) {
    const parsed = ownerProfileUpdateSchema.safeParse({ cardId: "card-a", expectedUpdatedAt: "version", portfolio: [], profile: { ...baseProfile, profileStatus: buildProfileStatusSavePayload(status) }, socialLinks: [] });
    assert.equal(parsed.success, true, `${status.type ?? "cleared"} / ${status.duration}`);
  }
  assert.equal(ownerProfileUpdateSchema.safeParse({ cardId: "card-a", expectedUpdatedAt: "version", portfolio: [], profile: baseProfile, socialLinks: [] }).success, true);
});

test("legacy enabled Song on Repeat remains a permanent status and new draft defaults off", () => {
  const migration = readFileSync(new URL("../migrations/0029_profile_status.sql", import.meta.url), "utf8");
  assert.match(migration, /song_on_repeat_enabled = 1/);
  assert.match(migration, /profile_status_duration = 'until-removed'/);
  assert.match(migration, /profile_status_expires_at = NULL/);
  const base = { slug: "slug", name: "A", title: "B", business: "C", bio: "", phone: "", email: "a@example.com", industry: "other" as const, socials: [], portfolio: [], songOnRepeat: music, cta: undefined };
  const draft = toProfileDraft(base);
  assert.equal(draft.profileStatus.enabled, false);
  assert.deepEqual(draft.profileStatus.music, music);
});

test("status editing is shared-draft based and public bubble has no disabled wrapper", () => {
  const appearance = readFileSync(new URL("../src/components/editor/appearance-editor.tsx", import.meta.url), "utf8");
  const editor = readFileSync(new URL("../src/components/editor/profile-status-editor.tsx", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  const bubble = readFileSync(new URL("../src/components/profile/profile-status-bubble.tsx", import.meta.url), "utf8");
  const header = readFileSync(new URL("../src/components/profile/profile-header.tsx", import.meta.url), "utf8");
  const db = readFileSync(new URL("../src/lib/db/profiles.ts", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../src/styles/themes.css", import.meta.url), "utf8");
  assert.match(appearance, /ProfileStatusEditor/);
  assert.match(editor, /window\.confirm/);
  assert.match(editor, /Renew Status/);
  assert.match(editor, /onClick=\{done\}>Done<\/button>/);
  assert.match(editor, /createPortal\([\s\S]*document\.body\)/);
  assert.match(editor, /className="profile-status-overlay manage-theme" data-manage-theme=\{document\.querySelector\("\.manage-theme"\)/);
  assert.match(editor, /onSongOnRepeatChange\([\s\S]*?\n    onChange\(next\);\n    setOpen\(false\);/);
  assert.match(editor, /setWorking\(\(previous\) => \(\{ \.\.\.previous, icon, changed: true \}\)\)/);
  assert.match(editor, /setWorking\(\(previous\) => \(\{ \.\.\.previous, type,/);
  assert.match(editor, /onClick=\{\(\) => setOpen\(false\)\}/);
  assert.match(editor, /aria-label="Close status editor and discard changes"/);
  assert.match(editor, /event\.key === "Escape"/);
  assert.match(editor, /event\.key !== "Tab"/);
  assert.match(styles, /\.profile-status-overlay \{ position: fixed; z-index: 2000;/);
  assert.match(styles, /\.profile-status-dialog-header \{ position: sticky;[\s\S]*?flex: none;[\s\S]*?env\(safe-area-inset-right/);
  assert.doesNotMatch(editor.slice(editor.indexOf("function updateMusic"), editor.indexOf("return <section")), /onSongOnRepeatChange/);
  assert.match(editor, /onSongOnRepeatChange/);
  assert.match(dashboard, /profileStatus: profileStatusPayload/);
  assert.match(dashboard, /buildProfileStatusSavePayload\(statusToSave\)/);
  assert.match(dashboard, /setSaving\(true\);/);
  assert.match(dashboard, /<SavingOverlay appearance=/);
  assert.match(dashboard, /router\.replace\(`\$\{getOwnerPublicCardPath\(profile\.slug\)\}\?saved=1`\)/);
  assert.match(db, /calculateProfileStatusExpiry\(requestedStatus\.duration\)/);
  assert.match(route, /requireOwnerRequest\(request, parsed\.data\.cardId\)/);
  assert.match(header, /profile\.profileStatus\?\.enabled \? <ProfileStatusBubble/);
  assert.match(bubble, /if \(!status\.enabled && !preview\) return null/);
  assert.match(bubble, /noopener noreferrer/);
});
