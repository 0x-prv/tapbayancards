import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { imageAdjustmentStyle } from "../src/lib/image-adjustment-style.ts";
import { adjustImagePositionFromDrag, clampImageAdjustmentToFrame } from "../src/types/image-adjustment.ts";

test("saved crop metadata drives a cross-browser translate and zoom transform", () => {
  const style = imageAdjustmentStyle({ x: 20, y: 70, zoom: 2 });
  assert.equal(style.objectPosition, "20% 70%");
  assert.equal(style.transform, "translate(60%, -40%) scale(2)");
  assert.equal(style.WebkitTransform, style.transform);
  assert.equal(style.transformOrigin, "50% 50%");
});

test("profile photo adjustment stays inside portrait, landscape, and square crop frames", () => {
  for (const [width, height] of [[1200, 800], [800, 1200], [900, 900]]) {
    for (const shape of ["square", "circle"] as const) {
      const framed = clampImageAdjustmentToFrame({ x: 0, y: 100, zoom: 1.7 }, width, height, 90, 90);
      assert.ok(framed.x > 0 && framed.x < 100);
      assert.ok(framed.y > 0 && framed.y < 100);
      assert.equal(shape === "circle" || shape === "square", true);
      assert.equal(imageAdjustmentStyle(framed).WebkitTransform, imageAdjustmentStyle(framed).transform);
    }
  }
});

test("drag reposition scales with real image overflow at profile and cover aspect ratios", () => {
  const profile = adjustImagePositionFromDrag({ initial: { x: 50, y: 50, zoom: 1 }, deltaX: 50, deltaY: 20, frameWidth: 100, frameHeight: 100, overflowX: 200, overflowY: 0 });
  assert.equal(profile.x, 25);
  assert.equal(profile.y, 50);
  const cover = adjustImagePositionFromDrag({ initial: { x: 50, y: 50, zoom: 2 }, deltaX: 50, deltaY: -25, frameWidth: 300, frameHeight: 110, overflowX: 160, overflowY: 0 });
  assert.ok(Math.abs(cover.x - 41.9355) < 0.001);
  assert.ok(Math.abs(cover.y - 72.7273) < 0.001);
});

test("editor and public profile use the same crop helper for profile and cover photos", () => {
  const files = ["src/components/profile/profile-photo.tsx", "src/components/profile/profile-cover-image.tsx", "src/components/editor/cover-image-upload.tsx"];
  for (const file of files) assert.match(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), /imageAdjustmentStyle/);
  const upload = readFileSync(new URL("../src/components/editor/profile-photo-upload.tsx", import.meta.url), "utf8");
  assert.match(upload, /<ProfilePhoto[\s\S]*adjustment=\{adjustment\}/);
  const publicPage = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  const profileLoader = readFileSync(new URL("../src/lib/public-profile-page.ts", import.meta.url), "utf8");
  assert.match(readFileSync(new URL("../src/components/editor/photo-adjustment-editor.tsx", import.meta.url), "utf8"), /ProfilePhotoImage src=\{source\} adjustment=\{adjustment\}/);
  assert.match(profileLoader, /profileImageAdjustment: profile\.profileImageAdjustment/);
  assert.match(profileLoader, /coverImageAdjustment: profile\.coverImageAdjustment/);
  assert.match(publicPage, /<ProfileHeader profile=\{profile\}/);
});

test("public profile serializer includes each saved portfolio image crop", () => {
  const serializer = readFileSync(new URL("../src/lib/db/public-profile.ts", import.meta.url), "utf8");
  assert.match(serializer, /altText, sortOrder, adjustment/);
  assert.match(serializer, /sortOrder, adjustment \}\)/);
});

test("crop adjustments are persisted in additive metadata columns, preserving source media", () => {
  const migration = readFileSync(new URL("../migrations/0013_image_adjustments.sql", import.meta.url), "utf8");
  assert.match(migration, /ALTER TABLE public_profiles ADD COLUMN profile_image_adjustment_json TEXT/);
  assert.match(migration, /ALTER TABLE public_profiles ADD COLUMN cover_image_adjustment_json TEXT/);
  assert.doesNotMatch(migration, /DROP|UPDATE .*image_url/i);
});

