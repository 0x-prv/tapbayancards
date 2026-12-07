import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { toProfileDraft, validateDraft } from "../src/components/owner/owner-types.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { parseOwnedProfileMediaUrl } from "../src/lib/storage/r2.ts";

const baseProfile = {
  name: "Alex Example", title: "Designer", business: "Example Studio", bio: "", industry: "barbershop", contact: { phone: "", email: "alex@example.com" }, appearanceMode: "light",
};

test("business fields are optional and safely validated", () => {
  const parsed = profileFieldsSchema.safeParse(baseProfile);
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.equal(parsed.data.businessName, "");
  assert.deepEqual(parsed.data.businessServices, []);
  assert.deepEqual(parsed.data.businessLinks, []);
  assert.equal(profileFieldsSchema.safeParse({ ...baseProfile, businessWebsite: "javascript:alert(1)" }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...baseProfile, businessWebsite: "https://user:pass@example.com" }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...baseProfile, businessLinks: [{ label: "Store", url: "data:text/html,x" }] }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...baseProfile, businessServices: [{ title: "", description: "" }] }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...baseProfile, businessServices: [{ title: "Consulting", description: "Advice", price: "From ₱500" }], businessLinks: [{ label: "Store", url: "https://example.com/store" }] }).success, true);
});

test("draft validation routes incomplete optional business rows to the dedicated editor", () => {
  const draft = toProfileDraft({ ...baseProfile, slug: "alex", phone: "123", email: "alex@example.com", profileImageUrl: undefined, coverImageUrl: undefined, socials: [], portfolio: [], skills: [], certifications: [], businessName: "", businessDescription: "", businessWebsite: "", businessServices: [{ title: "", description: "" }], businessLinks: [], cta: null } as never);
  assert.match(validateDraft(draft).businessDetails ?? "", /Complete or remove/);
});

test("public profile serialization includes persisted business fields", () => {
  const profile = { ...baseProfile, id: "profile-1", cardId: "card-1", slug: "alex", phone: "123", email: "alex@example.com", profileImageUrl: null, profileImageAdjustment: { x: 50, y: 50, zoom: 1 }, coverImageUrl: null, coverImageAdjustment: { x: 50, y: 50, zoom: 1 }, appearanceMode: "light", skills: [], certifications: [], businessName: "Example Studio", businessDescription: "Design work", businessLogoUrl: "/api/media/profiles/card-1/business-logo/logo.png", businessWebsite: "https://example.com", businessServices: [{ title: "Branding", description: "Identity systems" }], businessLinks: [{ label: "Book", url: "https://example.com/book" }], ctaLabel: null, ctaUrl: null, createdAt: "2026-01-01", updatedAt: "2026-01-01" } as never;
  const serialized = serializeLivePublicProfile({ profile, socialLinks: [], portfolio: [] } as never) as { profile: Record<string, unknown> };
  assert.equal(serialized.profile.businessName, "Example Studio");
  assert.equal(serialized.profile.businessWebsite, "https://example.com");
  assert.deepEqual(serialized.profile.businessServices, [{ title: "Branding", description: "Identity systems" }]);
});

test("business logo remains staged, owner authenticated, and public only after profile commit", () => {
  const upload = readFileSync(new URL("../src/app/api/upload/route.ts", import.meta.url), "utf8");
  const media = readFileSync(new URL("../src/app/api/media/[...key]/route.ts", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../migrations/0016_business_services.sql", import.meta.url), "utf8");
  assert.match(upload, /requireOwnerRequest\(request\)/);
  assert.match(upload, /kind === "profile" \|\| kind === "cover" \|\| kind === "business-logo"/);
  assert.match(media, /profile\.businessLogoUrl !== mediaUrlForKey\(storageKey\)/);
  assert.match(dashboard, /uploadMedia\(pendingBusinessLogoFile, "business-logo"\)/);
  assert.match(dashboard, /pendingBusinessLogoFile !== undefined/);
  assert.match(migration, /ALTER TABLE public_profiles ADD COLUMN business_services_json TEXT/);
  assert.doesNotMatch(migration, /DROP TABLE|DELETE FROM|DROP COLUMN/i);
});

test("internal profile media references must match the authenticated card and field kind", () => {
  const ownLogo = "/api/media/profiles/card-1/business-logo/logo.png";
  assert.equal(parseOwnedProfileMediaUrl(ownLogo, "card-1", "business-logo"), "profiles/card-1/business-logo/logo.png");
  assert.equal(parseOwnedProfileMediaUrl("/api/media/profiles/card-2/business-logo/logo.png", "card-1", "business-logo"), null);
  assert.equal(parseOwnedProfileMediaUrl("/api/media/profiles/card-1/profile/photo.png", "card-1", "business-logo"), null);
  assert.equal(parseOwnedProfileMediaUrl(`${ownLogo}?v=2`, "card-1", "business-logo"), null);
  assert.equal(parseOwnedProfileMediaUrl("https://images.example.com/logo.png", "card-1", "business-logo"), null);
  const route = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  assert.match(route, /parseOwnedProfileMediaUrl\(value, session\.cardId, kind\)/);
  assert.match(route, /getMediaObject\(storageKey\)/);
});

