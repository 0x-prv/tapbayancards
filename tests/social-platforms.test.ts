import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeSocialUrl, SOCIAL_PLATFORMS, SOCIAL_PLATFORM_META, validateSocialUrl } from "../src/types/social.ts";
import { socialLinksInputSchema } from "../src/lib/validation/social.ts";
import { toProfileDraft } from "../src/components/owner/owner-types.ts";
import type { PublicProfile } from "../src/types/profile.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the six additional social platforms are shared by setup, Manage, validation, and rendering", () => {
  for (const platform of ["discord", "whatsapp", "threads", "x", "telegram", "spotify"] as const) {
    assert.ok(SOCIAL_PLATFORMS.includes(platform));
    assert.ok(SOCIAL_PLATFORM_META[platform].label);
    assert.match(source("../src/components/owner/activation-form.tsx"), /SOCIAL_PLATFORM_META/);
    assert.match(source("../src/components/editor/social-editor.tsx"), /SOCIAL_PLATFORM_META/);
    assert.match(source("../src/components/profile/social-icon-links.tsx"), new RegExp(`\\b${platform}:`));
  }
});

test("social usernames, phones, and supported URL forms normalize to HTTPS destinations", () => {
  assert.equal(normalizeSocialUrl("discord", "https://discord.gg/Invite-123"), "https://discord.gg/Invite-123");
  assert.equal(normalizeSocialUrl("discord", "https://discord.com/users/12345678901234567"), "https://discord.com/users/12345678901234567");
  assert.equal(normalizeSocialUrl("whatsapp", "+63 (917) 123-4567"), "https://wa.me/639171234567");
  assert.equal(normalizeSocialUrl("whatsapp", "https://api.whatsapp.com/send?phone=639171234567"), "https://wa.me/639171234567");
  assert.equal(normalizeSocialUrl("threads", "@sample.user"), "https://threads.net/@sample.user");
  assert.equal(normalizeSocialUrl("x", "https://twitter.com/sample_user"), "https://x.com/sample_user");
  assert.equal(normalizeSocialUrl("x", "sample_user"), "https://x.com/sample_user");
  assert.equal(normalizeSocialUrl("telegram", "@sample_user"), "https://t.me/sample_user");
  assert.equal(normalizeSocialUrl("spotify", "https://open.spotify.com/artist/abc123"), "https://open.spotify.com/artist/abc123");
  assert.equal(normalizeSocialUrl("spotify", "https://open.spotify.com/playlist/abc123?si=xyz"), "https://open.spotify.com/playlist/abc123?si=xyz");
});

test("social validation rejects unsafe schemes, deceptive hosts, and unsupported paths", () => {
  assert.ok(validateSocialUrl("discord", "javascript:alert(1)"));
  assert.ok(validateSocialUrl("discord", "https://discord.gg.attacker.test/invite"));
  assert.ok(validateSocialUrl("whatsapp", "+1 23"));
  assert.ok(validateSocialUrl("threads", "https://threads.net.attacker.test/@name"));
  assert.ok(validateSocialUrl("x", "https://x.com/home"));
  assert.ok(validateSocialUrl("telegram", "https://t.me/a"));
  assert.ok(validateSocialUrl("spotify", "https://spotify.attacker.test/artist/abc"));
  const api = socialLinksInputSchema.safeParse([{ platform: "threads", url: "https://threads.net.attacker.test/@name", enabled: true }]);
  assert.equal(api.success, false);
  const normalized = socialLinksInputSchema.parse([{ platform: "whatsapp", url: "+639171234567", enabled: true }]);
  assert.equal(normalized[0].url, "https://wa.me/639171234567");
});

test("public social icons stay conditional, accessible, circular, centered, and naturally wrapping", () => {
  const icons = source("../src/components/profile/social-icon-links.tsx");
  const css = source("../src/styles/themes.css");
  assert.match(icons, /if \(!links\.length\) return null/);
  assert.match(icons, /aria-label=\{`Open \$\{label\} for \$\{profileName\}`\}/);
  assert.match(icons, /isWebSocialUrl\(destination\) \? \{ target: "_blank", rel: "noopener noreferrer" \}/);
  assert.match(css, /\.profile-social-icons \{[^}]*flex-wrap: wrap; justify-content: center/);
  assert.match(css, /\.profile-social-icon-link \{ display: grid; width: 48px; height: 48px/);
});

test("setup and Manage share saved social data and the logo returns directly to the current public slug", () => {
  const activation = source("../src/components/owner/activation-form.tsx");
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  const publicView = source("../src/components/profile/public-profile-view.tsx");
  assert.match(activation, /socialLinks: draft\.socials/);
  assert.match(dashboard, /socialLinks: draft\.socials/);
  assert.match(dashboard, /<Link href=\{getOwnerPublicCardPath\(profile\.slug\)\}/);
  assert.match(dashboard, /if \(saving\) event\.preventDefault\(\)/);
  assert.doesNotMatch(dashboard, /onClick=\{[^}]*handleSave/);
  assert.match(publicView, /tapbayan:profile-appearance:/);
});

test("migration expands the platform constraint without replacing customer rows", () => {
  const migration = source("../migrations/0026_expand_social_platforms.sql");
  assert.match(migration, /INSERT INTO social_links_new[\s\S]*SELECT id, profile_id, platform, url, enabled, created_at, updated_at FROM social_links/);
  assert.match(migration, /'discord'.*'whatsapp'.*'threads'.*'x'.*'telegram'.*'spotify'/);
});

function hydrateManageSocials(savedSocials: PublicProfile["socials"]) {
  const profile = {
    slug: "owner-profile", name: "Owner", title: "", business: "", bio: "", phone: "", email: "", industry: "default",
    socials: savedSocials, portfolio: [],
  } as PublicProfile;
  return toProfileDraft(profile).socials;
}

test("Manage hydrates all platforms into the actual editor rows for legacy, empty, setup, and mixed profiles", () => {
  const originalPlatforms = SOCIAL_PLATFORMS.slice(0, 6);
  const oldOnly = originalPlatforms.map((platform) => ({ platform, url: "", enabled: false }));
  const newlyActivated = SOCIAL_PLATFORMS.map((platform) => ({ platform, url: "", enabled: false }));
  const mixtures = [
    ...originalPlatforms.slice(0, 3).map((platform) => ({ platform, url: `https://${platform}.example/user`, enabled: true })),
    { platform: "discord" as const, url: "https://discord.gg/invite", enabled: true },
    { platform: "spotify" as const, url: "https://open.spotify.com/artist/abc123", enabled: true },
  ];
  const profiles = [oldOnly, [], newlyActivated, mixtures];

  for (const socials of profiles) {
    const rows = hydrateManageSocials(socials as PublicProfile["socials"]);
    assert.deepEqual(rows.map(({ platform }) => platform), [...SOCIAL_PLATFORMS]);
    for (const platform of SOCIAL_PLATFORMS) assert.ok(rows.some((row) => row.platform === platform), `${platform} missing from Manage editor rows`);
  }

  const mixedRows = hydrateManageSocials(mixtures as PublicProfile["socials"]);
  assert.equal(mixedRows.find((row) => row.platform === "instagram")?.url, "https://instagram.example/user");
  assert.equal(mixedRows.find((row) => row.platform === "discord")?.url, "https://discord.gg/invite");
  assert.equal(mixedRows.find((row) => row.platform === "spotify")?.url, "https://open.spotify.com/artist/abc123");
  for (const platform of SOCIAL_PLATFORMS.filter((item) => !mixtures.some((row) => row.platform === item))) {
    assert.deepEqual(mixedRows.find((row) => row.platform === platform), { platform, url: "", enabled: false });
  }

  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  const editor = source("../src/components/editor/social-editor.tsx");
  assert.match(dashboard, /const initialDraft = \{ \.\.\.toProfileDraft\(profile\)/);
  assert.match(dashboard, /<SocialEditor draft=\{props\.draft\}/);
  assert.match(editor, /draft\.socials\.map\(\(social\) =>/);
  assert.match(editor, /SOCIAL_PLATFORM_META\[social\.platform\]/);
});
