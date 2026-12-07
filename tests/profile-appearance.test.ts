import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appearanceModeSchema, profileFieldsSchema } from "../src/lib/validation/profile.ts";

const validProfile = {
  name: "Ari Santos",
  title: "Designer",
  business: "Ari Studio",
  bio: "",
  industry: "default",
  contact: { phone: "+639171234567", email: "ari@example.com" },
};

test("appearance is restricted to light and dark and defaults existing profile submissions to light", () => {
  assert.equal(appearanceModeSchema.parse(undefined), "light");
  assert.equal(appearanceModeSchema.parse("dark"), "dark");
  assert.equal(appearanceModeSchema.safeParse("system").success, false);
  assert.equal(profileFieldsSchema.parse(validProfile).appearanceMode, "light");
  assert.equal(profileFieldsSchema.safeParse({ ...validProfile, appearanceMode: "system" }).success, false);
});

test("appearance persistence is an additive local migration and is mapped to public data", () => {
  const migration = readFileSync(new URL("../migrations/0012_profile_appearance.sql", import.meta.url), "utf8");
  const persistence = readFileSync(new URL("../src/lib/db/profiles.ts", import.meta.url), "utf8");
  const serialization = readFileSync(new URL("../src/lib/db/public-profile.ts", import.meta.url), "utf8");
  assert.match(migration, /ADD COLUMN appearance_mode TEXT NOT NULL DEFAULT 'light'/);
  assert.match(migration, /CHECK \(appearance_mode IN \('light', 'dark'\)\)/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN/i);
  assert.match(persistence, /appearance_mode = \?12/);
  assert.match(persistence, /input\.appearanceMode/);
  assert.match(serialization, /appearanceMode: value\.profile\.appearanceMode/);
});
