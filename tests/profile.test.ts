import test from "node:test";
import assert from "node:assert/strict";
import { calculateProfileStatusExpiry, contactInformationSchema, ctaConfigurationSchema, industryIdSchema, profileFieldsSchema, profileStatusSchema, publicSlugSchema, songOnRepeatSchema } from "../src/lib/validation/profile.ts";

test("profile validation rejects invalid industry, contact, and CTA values", () => {
  assert.equal(industryIdSchema.safeParse("not-an-industry").success, false);
  assert.equal(contactInformationSchema.safeParse({ phone: "", email: "bad" }).success, false);
  assert.equal(ctaConfigurationSchema.safeParse({ label: "", url: "not-a-url" }).success, false);
  assert.equal(publicSlugSchema.safeParse("Not A Slug").success, false);
});

test("profile validation accepts the existing profile shape", () => {
  const result = profileFieldsSchema.safeParse({ name: "Marco Reyes", title: "Professional Barber", business: "Marco's Barbershop", bio: "A profile", industry: "barbershop", contact: { phone: "+639171234567", email: "marco@example.com" }, cta: { label: "Book", url: "https://example.com/book" } });
  assert.equal(result.success, true);
  assert.equal(ctaConfigurationSchema.safeParse({ label: "Book", url: "mailto:marco@example.com" }).success, false);
});

test("profile validation accepts only safe cover media references", () => {
  const base = { name: "A", title: "B", business: "C", bio: "", industry: "other" as const, contact: { phone: "", email: "a@example.com" }, cta: null };
  assert.equal(profileFieldsSchema.safeParse({ ...base, coverImageUrl: "/api/media/profiles/card-1/cover/image.webp" }).success, true);
  assert.equal(profileFieldsSchema.safeParse({ ...base, coverImageUrl: "/api/media/../private/hash.webp" }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...base, coverImageUrl: "javascript:alert(1)" }).success, false);
});

test("Song on Repeat defaults to hidden and accepts valid optional music data", () => {
  const base = { name: "A", title: "B", business: "C", bio: "", industry: "other" as const, contact: { phone: "", email: "a@example.com" }, cta: null };
  const parsed = profileFieldsSchema.parse(base);
  assert.equal(parsed.songOnRepeat, undefined);
  assert.equal(songOnRepeatSchema.safeParse({ enabled: true, title: " Glimpse of Us ", artist: " Joji ", url: "https://open.spotify.com/track/example" }).success, true);
  assert.equal(songOnRepeatSchema.safeParse({ enabled: false, title: "", artist: "", url: "" }).success, true);
  assert.equal(songOnRepeatSchema.safeParse({ enabled: true, title: "", artist: "", url: "" }).success, false);
});

test("Song on Repeat allows only approved HTTPS music hosts", () => {
  const valid = ["https://open.spotify.com/track/abc", "https://music.apple.com/us/album/a/123", "https://youtube.com/watch?v=abc", "https://www.youtube.com/watch?v=abc", "https://m.youtube.com/watch?v=abc", "https://music.youtube.com/watch?v=abc", "https://youtu.be/abc"];
  for (const url of valid) assert.equal(songOnRepeatSchema.safeParse({ enabled: false, title: "Song", artist: "", url }).success, true, url);
  const invalid = ["http://open.spotify.com/track/abc", "javascript:alert(1)", "https://open.spotify.com.evil.example/track/x", "https://user:pass@open.spotify.com/track/x", "https://youtube.com.evil.test/watch?v=x", "https://example.com/song"];
  for (const url of invalid) assert.equal(songOnRepeatSchema.safeParse({ enabled: false, title: "Song", artist: "", url }).success, false, url);
});

test("Profile Status validates text, type, icon, duration and server-calculated expiry", () => {
  const base = { enabled: true, type: "at-work", text: "At work", icon: "briefcase", duration: "24-hours", changed: true, music: { enabled: false, title: "", artist: "", url: "" } } as const;
  assert.equal(profileStatusSchema.safeParse(base).success, true);
  assert.equal(profileStatusSchema.safeParse({ ...base, icon: "alien" }).success, false);
  assert.equal(profileStatusSchema.safeParse({ ...base, duration: "2-hours" }).success, false);
  assert.equal(profileStatusSchema.safeParse({ ...base, type: "custom", text: " " }).success, false);
  assert.equal(profileStatusSchema.safeParse({ ...base, type: "custom", text: "x".repeat(61) }).success, false);
  const now = new Date("2026-11-27T00:00:00.000Z");
  assert.equal(calculateProfileStatusExpiry("1-hour", now), "2026-11-27T01:00:00.000Z");
  assert.equal(calculateProfileStatusExpiry("7-days", now), "2026-12-04T00:00:00.000Z");
  assert.equal(calculateProfileStatusExpiry("until-removed", now), null);
});
