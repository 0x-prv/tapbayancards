import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { GET as publicProfileGet } from "../src/app/api/profiles/[id]/route.ts";
import { getContactActionDestinations } from "../src/lib/profile-actions.ts";
import { filterPublicProfileSections } from "../src/lib/profile-sections.ts";
import { buildVCardDataUrl } from "../src/lib/vcard.ts";
import { getProfileByCardId } from "../src/lib/db/profiles.ts";
import { createDefaultSectionConfig } from "../src/types/profile-sections.ts";
import { NextRequest } from "next/server";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; close(): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

function createFixture() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  const migrations = readdirSync(new URL("../migrations/", import.meta.url)).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const migration of migrations) sqlite.exec(readFileSync(new URL(`../migrations/${migration}`, import.meta.url), "utf8"));

  const disabled = createDefaultSectionConfig();
  disabled.sections = disabled.sections.map((section) => section.id === "contact-me" ? { ...section, enabled: false } : section);
  const sections = JSON.stringify(disabled);
  for (const [cardId, profileId, slug, config] of [
    ["card-hidden", "profile-hidden", "hidden-contact", sections],
    ["card-legacy", "profile-legacy", "legacy-contact", null],
    ["card-new", "profile-new", "new-contact", JSON.stringify(createDefaultSectionConfig())],
  ] as const) {
    sqlite.prepare("INSERT INTO nfc_cards (id, card_code, industry_id, status) VALUES (?, ?, ?, 'active')").run(cardId, cardId.toUpperCase(), "barbershop");
    sqlite.prepare("INSERT INTO public_profiles (id, card_id, slug, name, title, business, bio, phone, email, industry_id, sections_config_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(profileId, cardId, slug, "Private Contact Owner", "Maker", "Studio", "Public bio", "+639171234567", "owner@example.com", "barbershop", config, "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  }
  sqlite.prepare("INSERT INTO social_links (id, profile_id, platform, url, enabled) VALUES (?, ?, ?, ?, 1)").run("social-hidden", "profile-hidden", "instagram", "https://instagram.com/public-owner");

  const database = {
    prepare(sql: string) {
      let values: unknown[] = [];
      return {
        bind(...next: unknown[]) { values = next; return this; },
        run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; },
        first<T>() { return (sqlite.prepare(sql).get(...values as SqlValue[]) ?? null) as T | null; },
        all<T>() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) as T[] }; },
      };
    },
  };
  return { sqlite, database: database as unknown as D1Database };
}

test("public profile API, contact actions, vCard, legacy defaults, and owner data respect Contact Me visibility", async () => {
  const { sqlite, database } = createFixture();
  const contextKey = Symbol.for("__cloudflare-context__");
  const priorContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database } };
  try {
    const hiddenResponse = await publicProfileGet(new NextRequest("https://local.test/api/profiles/profile-hidden"), { params: Promise.resolve({ id: "profile-hidden" }) });
    assert.equal(hiddenResponse.status, 200);
    const hiddenBody = await hiddenResponse.json() as { profile: { name: string; title: string; business: string; phone: string; email: string }; socialLinks: Array<{ platform: string }> };
    assert.equal(hiddenBody.profile.phone, "");
    assert.equal(hiddenBody.profile.email, "");
    assert.doesNotMatch(JSON.stringify(hiddenBody), /\+639171234567|owner@example\.com/);
    assert.deepEqual(hiddenBody.socialLinks.map((link) => link.platform), ["instagram"]);
    assert.deepEqual(getContactActionDestinations(hiddenBody.profile, "data:text/vcard,contact").map((action) => action.kind), ["save"]);
    const apiVcard = decodeURIComponent(buildVCardDataUrl(hiddenBody.profile).split(",")[1]!);
    assert.doesNotMatch(apiVcard, /TEL;|EMAIL:owner@example\.com/);

    const publicProfile = filterPublicProfileSections({ slug: "hidden-contact", name: "Private Contact Owner", title: "Maker", business: "Studio", bio: "Public bio", phone: "+639171234567", email: "owner@example.com", industry: "barbershop", portfolio: [], sectionsConfig: JSON.parse(String(sqlite.prepare("SELECT sections_config_json FROM public_profiles WHERE id=?").get("profile-hidden")?.sections_config_json)) as ReturnType<typeof createDefaultSectionConfig>, socials: [{ platform: "instagram", url: "https://instagram.com/public-owner", enabled: true }] });
    const actions = getContactActionDestinations(publicProfile, "data:text/vcard,contact");
    assert.deepEqual(actions.map((action) => action.kind), ["save"]);
    const vcard = decodeURIComponent(buildVCardDataUrl(publicProfile).split(",")[1]!);
    assert.match(vcard, /FN:Private Contact Owner/);
    assert.match(vcard, /ORG:Studio/);
    assert.doesNotMatch(vcard, /TEL;|EMAIL:owner@example\.com/);

    // Older cards without a saved section configuration retain the existing
    // default (enabled) behavior.
    const legacyResponse = await publicProfileGet(new NextRequest("https://local.test/api/profiles/profile-legacy"), { params: Promise.resolve({ id: "profile-legacy" }) });
    const legacyBody = await legacyResponse.json() as { profile: { phone: string; email: string } };
    assert.equal(legacyBody.profile.phone, "+639171234567");
    assert.equal(legacyBody.profile.email, "owner@example.com");
    const newCardResponse = await publicProfileGet(new NextRequest("https://local.test/api/profiles/profile-new"), { params: Promise.resolve({ id: "profile-new" }) });
    const newCardBody = await newCardResponse.json() as { profile: { phone: string; email: string } };
    assert.equal(newCardBody.profile.phone, "+639171234567");
    assert.equal(newCardBody.profile.email, "owner@example.com");

    // The public projection is separate from the owner record; hidden data is
    // retained and becomes public again when the owner re-enables the section.
    const ownerRecord = await getProfileByCardId("card-hidden", database);
    assert.equal(ownerRecord?.phone, "+639171234567");
    assert.equal(ownerRecord?.email, "owner@example.com");
    sqlite.prepare("UPDATE public_profiles SET sections_config_json=? WHERE id=?").run(JSON.stringify(createDefaultSectionConfig()), "profile-hidden");
    const restoredResponse = await publicProfileGet(new NextRequest("https://local.test/api/profiles/profile-hidden"), { params: Promise.resolve({ id: "profile-hidden" }) });
    const restoredBody = await restoredResponse.json() as { profile: { phone: string; email: string } };
    assert.equal(restoredBody.profile.phone, "+639171234567");
    assert.equal(restoredBody.profile.email, "owner@example.com");

    const publicCardPage = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
    const publicSectionPage = readFileSync(new URL("../src/app/(public)/card/[slug]/[section]/page.tsx", import.meta.url), "utf8");
    assert.match(publicCardPage, /filterPublicProfileSections\(loaded\.profile/);
    assert.match(publicCardPage, /getContactActionDestinations\(profile, vcardUrl\)/);
    assert.match(publicSectionPage, /filterPublicProfileSections\(loaded\.profile/);
  } finally {
    if (priorContext === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = priorContext;
    sqlite.close?.();
  }
});
