import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { EDITOR_SECTIONS } from "../src/components/owner/owner-types.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";

test("skills and certifications validate, default empty, and reject malformed entries", () => {
  const base = { name: "Owner", title: "Designer", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.com" } };
  const empty = profileFieldsSchema.parse(base);
  assert.deepEqual(empty.skills, []);
  assert.deepEqual(empty.certifications, []);
  const parsed = profileFieldsSchema.parse({ ...base, skills: [{ name: "Hair design", specialization: "Editorial styling", proficiency: "advanced" }], certifications: [{ title: "Color Certificate", issuer: "Academy", year: 2024 }] });
  assert.equal(parsed.skills[0].proficiency, "advanced");
  assert.equal(parsed.certifications[0].year, 2024);
  assert.equal(profileFieldsSchema.safeParse({ ...base, skills: [{ name: "", specialization: "" }] }).success, false);
});

test("expertise is in Manage navigation and public serialization keeps the saved items", () => {
  assert.ok(EDITOR_SECTIONS.some((section) => section.id === "content"));
  const profile = { id: "p", slug: "s", name: "N", title: "T", business: "B", bio: "", phone: "", email: "", industry: "barbershop", profileImageUrl: null, profileImageAdjustment: { x: 24, y: 63, zoom: 1.7 }, coverImageUrl: null, coverImageAdjustment: { x: 70, y: 40, zoom: 2 }, appearanceMode: "dark", skills: [{ name: "Cutting", specialization: "Fades", proficiency: "expert" }], certifications: [{ title: "License", issuer: "Guild", year: 2022 }], ctaLabel: null, ctaUrl: null, updatedAt: "today" };
  const serialized = serializeLivePublicProfile({ profile, socialLinks: [], portfolio: [] } as never);
  assert.deepEqual(serialized.profile.skills, profile.skills);
  assert.deepEqual(serialized.profile.certifications, profile.certifications);
  assert.deepEqual(serialized.profile.profileImageAdjustment, profile.profileImageAdjustment);
  assert.deepEqual(serialized.profile.coverImageAdjustment, profile.coverImageAdjustment);
});

test("owner profile persistence saves expertise and crop JSON in one D1 update", () => {
  const source = readFileSync(new URL("../src/lib/db/profiles.ts", import.meta.url), "utf8");
  assert.match(source, /skills_json = \?\d+, certifications_json = \?\d+/);
  assert.match(source, /JSON\.stringify\(input\.profileImageAdjustment\)/);
  assert.match(source, /JSON\.stringify\(input\.coverImageAdjustment\)/);
  assert.match(source, /JSON\.stringify\(input\.skills\)/);
  assert.match(source, /JSON\.stringify\(input\.certifications\)/);
});

test("profile and cover upload staging does not change D1 or replace existing R2 media before save", () => {
  const route = readFileSync(new URL("../src/app/api/upload/route.ts", import.meta.url), "utf8");
  const profileUploadBranch = route.slice(route.indexOf('if (kind === "profile" || kind === "cover" || kind === "business-logo")'), route.indexOf('return errorResponse("Unsupported image operation."'));
  assert.match(profileUploadBranch, /staged only/);
  assert.doesNotMatch(profileUploadBranch, /updateProfileImage|updateProfileCoverImage|deleteMediaObject/);
  const ownerRoute = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  assert.match(ownerRoute, /requireOwnerRequest\(request, parsed\.data\.cardId\)/);
});

