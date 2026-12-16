import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { isWebSocialUrl, normalizeSocialUrl, SOCIAL_PLATFORMS, SOCIAL_PLATFORM_META, validateSocialUrl } from "../src/types/social.ts";
import { socialLinksInputSchema } from "../src/lib/validation/social.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { toProfileDraft } from "../src/components/owner/owner-types.ts";
import type { PublicProfile } from "../src/types/profile.ts";
import type { ProfileRecord, SocialLinkRecord } from "../src/types/database.ts";

type SqlValue = string | number | null;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const VIBER = "viber://chat?number=%2B639171234567";

test("Viber is a social platform in setup, Manage, the live preview, and the public card", () => {
  assert.ok(SOCIAL_PLATFORMS.includes("viber"));
  assert.equal(SOCIAL_PLATFORMS.indexOf("viber"), SOCIAL_PLATFORMS.indexOf("whatsapp") + 1);
  assert.equal(SOCIAL_PLATFORM_META.viber.label, "Viber");
  assert.match(SOCIAL_PLATFORM_META.viber.placeholder, /09171234567/);
  for (const file of ["../src/components/editor/social-editor.tsx", "../src/components/profile/social-icon-links.tsx", "../src/components/profile/social-marquee.tsx", "../src/components/owner/live-card-preview.tsx"]) {
    assert.match(source(file), /viber: (SiViber|\{ label: "Viber", Icon: SiViber \})/, file);
  }
  const rows = toProfileDraft({ slug: "owner", name: "Owner", title: "", business: "", bio: "", phone: "", email: "", industry: "default", socials: [{ platform: "whatsapp", url: "https://wa.me/639171234567", enabled: true }], portfolio: [] } as PublicProfile).socials;
  assert.deepEqual(rows.find((row) => row.platform === "viber"), { platform: "viber", url: "", enabled: false });
  assert.equal(rows.find((row) => row.platform === "whatsapp")?.url, "https://wa.me/639171234567");
});

test("Viber numbers in local, international, and link forms become one chat link", () => {
  for (const input of ["09171234567", "0917 123 4567", "0917-123-4567", "+63 917 123 4567", "+639171234567", "639171234567", "+63 (917) 123-4567", VIBER, "viber://chat/?number=%2B639171234567", "viber://chat?number=639171234567", "viber://add?number=639171234567", "viber://chat?number=09171234567"]) {
    assert.equal(normalizeSocialUrl("viber", input), VIBER, input);
    assert.equal(validateSocialUrl("viber", input), undefined, input);
  }
  assert.equal(normalizeSocialUrl("viber", "+1 415 555 0100"), "viber://chat?number=%2B14155550100");
  assert.equal(normalizeSocialUrl("viber", "  "), "");
});

test("Viber rejects short numbers, other schemes, look-alike links, and extra link parts", () => {
  for (const input of ["0917123", "+0 917 123 4567", "0817 123 4567 12", "abc", "javascript:alert(1)", "https://viber.com/639171234567", "https://wa.me/639171234567", "viber://chat?number=abc", "viber://pa?chatURI=someone", "viber://chat.attacker.test?number=639171234567", "viber://chat?number=639171234567#x", "viber://user:pass@chat?number=639171234567"]) {
    assert.equal(normalizeSocialUrl("viber", input), null, input);
  }
  assert.equal(validateSocialUrl("viber", "0917123"), "Enter your Viber number, like 09171234567 or +639171234567.");
  assert.ok(validateSocialUrl("viber", ""));
});

test("the save API stores a typed Viber number as its chat link and refuses a bad one", () => {
  const saved = socialLinksInputSchema.parse([{ platform: "viber", url: "0917 123 4567", enabled: true }, { platform: "telegram", url: "", enabled: false }]);
  assert.deepEqual(saved, [{ platform: "viber", url: VIBER, enabled: true }]);
  assert.equal(socialLinksInputSchema.safeParse([{ platform: "viber", url: "https://viber.attacker.test/chat", enabled: true }]).success, false);
  assert.equal(socialLinksInputSchema.safeParse([{ platform: "viber", url: "", enabled: true }]).success, false);
});

test("the public card opens Viber in the app in place, while web socials keep a new tab", () => {
  assert.equal(isWebSocialUrl(VIBER), false);
  assert.equal(isWebSocialUrl("https://wa.me/639171234567"), true);
  assert.equal(isWebSocialUrl("javascript:alert(1)"), false);
  const icons = source("../src/components/profile/social-icon-links.tsx");
  // The public card shows only links that still normalize, and links to the normalized destination.
  assert.match(icons, /!normalizeSocialUrl\(social\.platform, social\.url\)\) return false/);
  assert.match(icons, /const destination = normalizeSocialUrl\(platform, url\) \?\? url;/);
  assert.match(icons, /href=\{destination\} \{\.\.\.\(isWebSocialUrl\(destination\) \? \{ target: "_blank", rel: "noopener noreferrer" \} : \{\}\)\}/);
  assert.doesNotMatch(icons, /href=\{destination\} target="_blank"/);
  assert.match(source("../src/components/profile/social-marquee.tsx"), /href=\{social\.url\} \{\.\.\.\(isWebSocialUrl\(social\.url\) \? \{ target: "_blank", rel: "noopener noreferrer" \} : \{\}\)\}/);
  // The stored link must survive the dedupe step, which parses it as a URL.
  assert.equal(new URL(VIBER).href, VIBER);
});

test("the public profile API keeps a saved Viber link but drops a tampered one", () => {
  const link = (platform: string, url: string): SocialLinkRecord => ({ id: platform + url, profileId: "profile-id", platform, url, enabled: true, createdAt: "now", updatedAt: "now" });
  const record = {
    id: "profile-id", cardId: "card-id", slug: "casey", name: "Casey", title: "", business: "", bio: "", phone: "", email: "", industry: "default",
    profileImageUrl: null, profileImageAdjustment: { x: 50, y: 50, zoom: 1 }, profilePhotoStyle: "classic-circle", coverImageUrl: null, coverImageAdjustment: { x: 50, y: 50, zoom: 1 }, professionCover: null,
    sectionsConfig: null, sectionContent: null, appearanceMode: "light", ctaLabel: null, ctaUrl: null, skills: [], certifications: [], businessName: "", businessDescription: "", businessLogoUrl: null, businessWebsite: null, businessServices: [], businessLinks: [], resume: null, createdAt: "now", updatedAt: "now",
  } as unknown as ProfileRecord;
  const kept = serializeLivePublicProfile({ profile: record, socialLinks: [link("viber", VIBER), link("whatsapp", "https://wa.me/639171234567")], portfolio: [] });
  assert.deepEqual(kept.socialLinks.map((social) => [social.platform, social.url]), [["viber", VIBER], ["whatsapp", "https://wa.me/639171234567"]]);
  const dropped = serializeLivePublicProfile({ profile: record, socialLinks: [link("viber", "javascript:alert(1)"), link("viber", "viber://chat.attacker.test?number=1")], portfolio: [] });
  assert.equal(dropped.socialLinks.length, 0);
});

test("migration 0035 allows Viber and keeps every saved social row", () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  const files = readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort();
  const viberIndex = files.indexOf("0035_social_viber.sql");
  assert.ok(viberIndex >= 0);
  const run = (file: string) => sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  files.slice(0, viberIndex).forEach(run);

  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,public_slug,industry_id,status) VALUES (?,?,?,?,?)").run("card-1", "CARD-1", "owner", "freelancer", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run("profile-1", "card-1", "owner", "Owner", "Maker", "Studio", "freelancer", "light", "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  const insert = "INSERT INTO social_links (id,profile_id,platform,url,enabled,created_at,updated_at) VALUES (?,?,?,?,?,?,?)";
  sqlite.prepare(insert).run("s-1", "profile-1", "whatsapp", "https://wa.me/639171234567", 1, "2020-01-02T00:00:00.000Z", "2020-01-03T00:00:00.000Z");
  sqlite.prepare(insert).run("s-2", "profile-1", "telegram", "https://t.me/sample_user", 0, "2020-01-04T00:00:00.000Z", "2020-01-05T00:00:00.000Z");
  assert.throws(() => sqlite.prepare(insert).run("s-3", "profile-1", "viber", VIBER, 1, "2020-01-06T00:00:00.000Z", "2020-01-06T00:00:00.000Z"), /CHECK constraint failed/);
  const before = sqlite.prepare("SELECT * FROM social_links ORDER BY id").all();

  run("0035_social_viber.sql");
  assert.deepEqual(sqlite.prepare("SELECT * FROM social_links ORDER BY id").all(), before);
  sqlite.prepare(insert).run("s-3", "profile-1", "viber", VIBER, 1, "2020-01-06T00:00:00.000Z", "2020-01-06T00:00:00.000Z");
  assert.throws(() => sqlite.prepare(insert).run("s-4", "profile-1", "viber", VIBER, 1, "2020-01-06T00:00:00.000Z", "2020-01-06T00:00:00.000Z"), /UNIQUE constraint failed/);
  assert.throws(() => sqlite.prepare(insert).run("s-5", "profile-1", "myspace", "https://myspace.com/x", 1, "2020-01-06T00:00:00.000Z", "2020-01-06T00:00:00.000Z"), /CHECK constraint failed/);
  assert.ok(sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_social_links_profile'").get());
  sqlite.exec("DELETE FROM public_profiles WHERE id = 'profile-1'");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM social_links").get()?.count, 0);
});
