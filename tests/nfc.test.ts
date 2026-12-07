import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("D1 schema enforces unique slugs, foreign keys, and card status constraints", () => {
  const sql = readFileSync(new URL("../migrations/0001_initial.sql", import.meta.url), "utf8");
  assert.match(sql, /PRAGMA foreign_keys = ON/);
  assert.match(sql, /public_slug TEXT UNIQUE/);
  assert.match(sql, /FOREIGN KEY|REFERENCES nfc_cards/);
  assert.match(sql, /CHECK \(status IN \('active', 'unclaimed', 'revoked'\)\)/);
});

test("D1 migrations are present and forward-compatible", () => {
  for (const file of ["0001_initial.sql", "0002_social_links.sql", "0003_portfolio.sql", "0004_nfc_cards.sql", "0005_admin_auth.sql", "0006_nfc_provisioning.sql", "0007_owner_sessions.sql", "0008_owner_claim_rate_limit.sql", "0009_owner_recovery.sql", "0010_cover_image.sql", "0011_portfolio_projects.sql", "0012_profile_appearance.sql", "0013_image_adjustments.sql", "0014_owner_links.sql", "0015_skills_expertise.sql", "0016_business_services.sql", "0017_profile_resume.sql", "0018_staged_portfolio_media.sql", "0019_profile_photo_style.sql", "0020_profession_covers.sql", "0021_profile_sections.sql"]) {
    const sql = readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8");
    assert.ok(sql.trim().length > 0, `${file} should not be empty`);
    assert.doesNotMatch(sql, /DROP TABLE|ALTER TABLE .* DROP/i, `${file} must not destructively rewrite data`);
  }
});

test("profile sections migration is additive and versioned JSON fields preserve legacy rows", () => {
  const sql = readFileSync(new URL("../migrations/0021_profile_sections.sql", import.meta.url), "utf8");
  assert.match(sql, /ADD COLUMN sections_config_json TEXT/);
  assert.match(sql, /ADD COLUMN section_content_json TEXT/);
  assert.doesNotMatch(sql, /UPDATE|DELETE|DROP/i);
});

test("profession cover migration adds constrained nullable fields without changing legacy profiles", () => {
  const sql = readFileSync(new URL("../migrations/0020_profession_covers.sql", import.meta.url), "utf8");
  assert.equal((sql.match(/ALTER TABLE public_profiles ADD COLUMN/g) ?? []).length, 5);
  assert.match(sql, /profession_cover_mode TEXT[\s\S]*'animated-profession'[\s\S]*'no-cover'/);
  assert.match(sql, /length\(profession_cover_label\) <= 80/);
  assert.match(sql, /profession_cover_animation_enabled IN \(0, 1\)/);
  assert.doesNotMatch(sql, /UPDATE public_profiles|DEFAULT/i);
});

test("cover image migration is additive and scoped to public profiles", () => {
  const sql = readFileSync(new URL("../migrations/0010_cover_image.sql", import.meta.url), "utf8");
  assert.match(sql, /ALTER TABLE public_profiles ADD COLUMN cover_image_url TEXT/);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN/i);
});

test("owner recovery migration stores single-use, expiring hashed-token records", () => {
  const sql = readFileSync(new URL("../migrations/0009_owner_recovery.sql", import.meta.url), "utf8");
  assert.match(sql, /token_hash TEXT NOT NULL UNIQUE/);
  assert.match(sql, /expires_at TEXT NOT NULL/);
  assert.match(sql, /used_at TEXT/);
  assert.match(sql, /owner_recovery_attempts/);
});

test("NFC provisioning stores hashes and supports idempotency without duplicate batch keys", () => {
  const sql = readFileSync(new URL("../migrations/0006_nfc_provisioning.sql", import.meta.url), "utf8");
  assert.match(sql, /activation_secret_hash TEXT/);
  assert.match(sql, /provisioning_requests/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_cards_provisioning_request_key/);
  assert.doesNotMatch(sql, /UNIQUE INDEX IF NOT EXISTS idx_cards_provisioning_request_key/);
});
