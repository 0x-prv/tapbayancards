import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeProfilePhotoStyle } from "../src/types/profile.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { ownerClaimSchema } from "../src/lib/validation/owner.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const minimalProfile = { name: "Alex Rivera", title: "Designer", business: "Rivera Studio", bio: "", industry: "default", contact: { phone: "+639171234567", email: "alex@example.com" } };

test("photo shape and Soft Fade are independent persisted settings with all four combinations", () => {
  for (const profilePhotoShape of ["square", "circle"] as const) for (const profilePhotoSoftFade of [false, true]) {
    const parsed = profileFieldsSchema.parse({ ...minimalProfile, profilePhotoShape, profilePhotoSoftFade });
    assert.equal(parsed.profilePhotoShape, profilePhotoShape);
    assert.equal(parsed.profilePhotoSoftFade, profilePhotoSoftFade);
  }
  assert.equal(profileFieldsSchema.safeParse({ ...minimalProfile, profilePhotoShape: "oval" }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...minimalProfile, profilePhotoSoftFade: "on" }).success, false);
});

test("redemption defaults and carries photo framing settings into the claim schema", () => {
  const claimed = ownerClaimSchema.parse({ cardId: "card-123", secret: "x".repeat(48), confirmPossession: true, profile: minimalProfile, socialLinks: [] });
  assert.equal(claimed.profile.profilePhotoShape, "circle");
  assert.equal(claimed.profile.profilePhotoSoftFade, false);
  assert.deepEqual(claimed.profile.profileImageAdjustment, { x: 50, y: 50, zoom: 1 });
  const activation = source("../src/components/owner/activation-form.tsx");
  assert.match(activation, /profilePhotoShape: draft\.profilePhotoShape/);
  assert.match(activation, /profilePhotoSoftFade: draft\.profilePhotoSoftFade/);
  // Framing, shape and fade start on their defaults at setup and are edited in Manage > Appearance.
  assert.doesNotMatch(activation, /PhotoAdjustmentEditor/);
  assert.match(activation, /uploadedProfileImageUrl/);
  assert.match(activation, /\/api\/owner\/profile/);
});

test("Manage exposes photo controls only in Appearance and saves adjustment values", () => {
  const editor = source("../src/components/editor/appearance-editor.tsx");
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  assert.match(editor, /Photo shape/);
  assert.match(editor, /Fade the photo edges/);
  assert.match(editor, /PhotoAdjustmentEditor label="Profile photo framing"/);
  assert.match(dashboard, /profileImageAdjustment: draft\.profileImageAdjustment/);
  assert.match(dashboard, /profilePhotoShape: draft\.profilePhotoShape/);
  assert.match(dashboard, /profilePhotoSoftFade: draft\.profilePhotoSoftFade/);
  assert.match(dashboard, /setProfilePhotoShape/);
  assert.match(dashboard, /setProfilePhotoSoftFade/);
  assert.match(dashboard, /case "profile": return <ProfileForm/);
  assert.doesNotMatch(dashboard, /case "profile"[^\n]*ProfilePhotoUpload|case "profile"[^\n]*PhotoAdjustmentEditor/);
  assert.match(editor, /ProfilePhotoUpload/);
  assert.match(editor, /onProfileFileChange/);
});

test("photo editor and public routes share the same framing renderer and normalized crop transform", () => {
  const adjustment = source("../src/lib/image-adjustment-style.ts");
  const editor = source("../src/components/editor/photo-adjustment-editor.tsx");
  const renderer = source("../src/components/profile/profile-photo.tsx");
  const header = source("../src/components/profile/profile-header.tsx");
  const section = source("../src/components/profile/public-section-view.tsx");
  assert.match(adjustment, /normalizeImageAdjustment/);
  assert.match(adjustment, /translate\(\$\{panX\}%/);
  assert.match(editor, /ProfilePhotoImage src=\{source\} adjustment=\{adjustment\}/);
  assert.match(renderer, /imageAdjustmentStyle\(adjustment\)/);
  assert.match(editor, /photo-adjustment-frame--\$\{shape\}/);
  assert.match(header, /shape=\{profile\.profilePhotoShape\} softFade=\{profile\.profilePhotoSoftFade\}/);
  assert.match(section, /shape=\{profile\.profilePhotoShape\} softFade=\{profile\.profilePhotoSoftFade\}/);
  assert.match(source("../src/styles/themes.css"), /\.profile-photo--soft-fade \.profile-photo-image/);
  assert.match(source("../src/styles/themes.css"), /\.photo-adjustment-frame--soft-fade \.profile-photo-image/);
});

test("save bar is fixed in a body portal on mobile with safe-area content clearance", () => {
  const bar = source("../src/components/editor/save-bar.tsx");
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  const css = source("../src/styles/themes.css");
  assert.match(bar, /createPortal\(<div className="manage-theme owner-save-bar-mobile" data-manage-theme=\{appearance\}[\s\S]*document\.body/);
  assert.match(css, /\.owner-save-bar-mobile \{ position: fixed/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(dashboard, /owner-editor-scroll-content\$\{saveBarVisible \? " has-fixed-save-bar" : ""\}/);
  assert.match(css, /\.owner-editor-scroll-content\.has-fixed-save-bar \{ padding-bottom:/);
});

test("shape, fade, and framing persist through D1 and reload into owner and public profiles", () => {
  const migration = source("../migrations/0025_profile_photo_and_google_email.sql");
  assert.match(migration, /ADD COLUMN profile_photo_shape/);
  assert.match(migration, /ADD COLUMN profile_photo_soft_fade/);
  assert.match(migration, /profile_photo_shape = 'square', profile_photo_soft_fade = 1/);
  const db = source("../src/lib/db/profiles.ts");
  const claim = source("../src/lib/db/owner-claims.ts");
  const owner = source("../src/app/(owner)/my-card/page.tsx");
  const session = source("../src/app/api/owner/session/route.ts");
  const pub = source("../src/lib/db/public-profile.ts");
  assert.match(db, /profile_photo_shape = excluded\.profile_photo_shape/);
  assert.match(db, /profilePhotoShape: row\.profile_photo_shape/);
  assert.match(claim, /profile_photo_shape,[\s\S]*profile\.profilePhotoShape/);
  assert.match(owner, /profilePhotoShape: profile\.profilePhotoShape/);
  assert.match(session, /profilePhotoSoftFade: profile\.profilePhotoSoftFade/);
  assert.match(pub, /profilePhotoShape: publicProfile\.profilePhotoShape/);
});

test("legacy profile style normalization remains backward compatible", () => {
  assert.equal(normalizeProfilePhotoStyle("soft-fade"), "soft-fade");
  assert.equal(normalizeProfilePhotoStyle("classic-circle"), "classic-circle");
  assert.equal(normalizeProfilePhotoStyle("rounded-square"), "rounded-square");
  assert.equal(normalizeProfilePhotoStyle("unknown"), "classic-circle");
});
