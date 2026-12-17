import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { buildVCardLines } from "../src/lib/vcard.ts";
import { buildProfileMenuGroups } from "../src/lib/profile-menu.ts";
import { getProfileIdentityLines, normalizeProfileIdentity, setProfileTypeEnabled, type ProfileIdentity } from "../src/types/profile-identity.ts";
import { toProfileDraft } from "../src/components/owner/owner-types.ts";
import { groupProfileMenuSections, groupSectionsByProfileType, moveSectionWithinGroup, PROFILE_SECTION_REGISTRY, PROFILE_TYPE_SECTIONS, SHARED_PROFILE_SECTIONS, isSectionForProfileType } from "../src/types/profile-sections.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const base = { bio: "", industry: "barbershop", contact: { phone: "", email: "owner@example.com" } };
const gamer: ProfileIdentity = { profileType: "gamer", profileTypes: ["gamer"], studentStatus: "", school: "", course: "", ign: "CaseyPlays", mainGame: "Mobile Legends: Bang Bang", team: "Night Owls Guild" };
const sections = PROFILE_SECTION_REGISTRY.map(({ id, type, title, icon }, order) => ({ id, type, label: title, icon, order }));

test("a gamer profile validates and shows IGN, main game and team under the name", () => {
  const parsed = profileFieldsSchema.parse({ ...base, name: "Casey", title: "Old Job", business: "Old Company", identity: gamer });
  assert.deepEqual(parsed.identity, gamer);
  assert.deepEqual(getProfileIdentityLines(parsed).map((line) => line.value), ["CaseyPlays", "Mobile Legends: Bang Bang", "Night Owls Guild"]);
  assert.equal(profileFieldsSchema.safeParse({ ...base, identity: { ...gamer, ign: "x".repeat(81) } }).success, false);
  assert.equal(profileFieldsSchema.safeParse({ ...base, identity: { profileType: "gamer" } }).success, true);
});

test("Save Contact for gamers uses the team as organization and never the stored company", () => {
  const lines = buildVCardLines({ name: "Casey", title: "Old Job", business: "Old Company", phone: "", email: "", identity: gamer });
  assert.ok(lines.includes("ORG:Night Owls Guild"));
  assert.ok(lines.includes("TITLE:IGN CaseyPlays\\, Mobile Legends: Bang Bang"));
  assert.equal(lines.some((line) => line.includes("Old Company") || line.includes("Old Job")), false);
});

test("profile types can be turned on together, the last one stays on, and details are kept", () => {
  let identity = normalizeProfileIdentity({ profileType: "professional", school: "UP", ign: "CaseyPlays" });
  assert.deepEqual(identity.profileTypes, ["professional"]);
  identity = setProfileTypeEnabled(identity, "gamer", true);
  identity = setProfileTypeEnabled(identity, "student", true);
  assert.deepEqual(identity.profileTypes, ["professional", "student", "gamer"]);
  assert.equal(identity.profileType, "professional");
  // Turning off the main type moves "shown under your name" to the first one left.
  identity = setProfileTypeEnabled(identity, "professional", false);
  assert.deepEqual([identity.profileType, identity.profileTypes], ["student", ["student", "gamer"]]);
  identity = setProfileTypeEnabled(setProfileTypeEnabled(identity, "student", false), "gamer", false);
  assert.deepEqual(identity.profileTypes, ["gamer"]);
  assert.equal(identity.school, "UP");
  assert.equal(identity.ign, "CaseyPlays");
  // Stored data from before toggles reads as just the main type; a bad list never drops the main type.
  assert.deepEqual(normalizeProfileIdentity({ profileType: "student" }).profileTypes, ["student"]);
  assert.deepEqual(normalizeProfileIdentity({ profileType: "gamer", profileTypes: ["teacher", "professional"] }).profileTypes, ["professional", "gamer"]);
  assert.deepEqual(profileFieldsSchema.parse({ ...base, identity: { profileType: "student", profileTypes: ["gamer"] } }).identity?.profileTypes, ["student", "gamer"]);
  assert.equal(profileFieldsSchema.safeParse({ ...base, identity: { profileTypes: ["teacher"] } }).success, false);
  assert.deepEqual(toProfileDraft({ slug: "x", name: "", title: "", business: "", bio: "", phone: "", email: "", industry: "barbershop", identity: { ...gamer, profileTypes: ["student", "gamer"] } }).identity?.profileTypes, ["student", "gamer"]);
});

test("every built-in section belongs to at least one profile type, and shared and custom sections to all", () => {
  for (const { type } of PROFILE_SECTION_REGISTRY) {
    assert.ok((SHARED_PROFILE_SECTIONS as readonly string[]).includes(type) || Object.values(PROFILE_TYPE_SECTIONS).some((list) => (list as readonly string[]).includes(type)), `${type} has no profile type`);
  }
  for (const type of ["professional", "student", "gamer"] as const) {
    assert.ok(isSectionForProfileType({ type: "custom" }, type));
    assert.ok(isSectionForProfileType({ type: "about-me" }, type));
  }
  assert.ok(isSectionForProfileType({ type: "gaming-ids" }, "gamer"));
  assert.equal(isSectionForProfileType({ type: "gaming-ids" }, "professional"), false);
  assert.equal(isSectionForProfileType({ type: "booking" }, "student"), false);
});

test("Manage groups sections by the turned-on types and keeps the saved order", () => {
  const ordered = [...sections, { id: "custom-a", type: "custom", label: "Mine", icon: "star", order: 99 }];
  const gamerOnly = groupSectionsByProfileType(ordered, ["gamer"]);
  assert.deepEqual(gamerOnly.forType.map((section) => section.id), ["about-me", "highlights", "achievements", "contact-me", "gallery", "gaming-ids", "custom-a"]);
  assert.equal(gamerOnly.forType.length + gamerOnly.other.length, ordered.length);
  const both = groupSectionsByProfileType(ordered, ["student", "gamer"]);
  assert.ok(both.forType.some((section) => section.id === "education"));
  assert.ok(both.forType.some((section) => section.id === "gaming-ids"));
  assert.ok(both.other.some((section) => section.id === "booking"));
});

test("moving a section inside its group never moves sections outside the group", () => {
  const ordered = sections.map(({ id, type, order }) => ({ id, type, order }));
  const { forType } = groupSectionsByProfileType(ordered, ["gamer"]);
  // Gaming IDs moves up past Gallery: only those two trade places.
  const next = moveSectionWithinGroup(ordered, forType, "gaming-ids", -1)!;
  const before = ordered.map((section) => section.id);
  const after = next.map((section) => section.id);
  const gallery = before.indexOf("gallery");
  const gaming = before.indexOf("gaming-ids");
  assert.equal(after[gallery], "gaming-ids");
  assert.equal(after[gaming], "gallery");
  assert.deepEqual(after.filter((id) => id !== "gallery" && id !== "gaming-ids"), before.filter((id) => id !== "gallery" && id !== "gaming-ids"));
  assert.deepEqual(next.map((section) => section.order), next.map((_, index) => index));
  assert.equal(moveSectionWithinGroup(ordered, forType, "about-me", -1), null);
  assert.equal(moveSectionWithinGroup(ordered, forType, "booking", 1), null);
});

test("the public menu groups visible sections by turned-on type, with the rest under More", () => {
  const visible = sections.filter((section) => ["about-me", "projects", "education", "gaming-ids", "booking", "contact-me"].includes(section.id));
  const groups = groupProfileMenuSections(visible, ["student", "gamer"]);
  assert.deepEqual(groups.map((group) => [group.key, group.sections.map((section) => section.id)]), [
    ["student", ["projects", "education"]],
    ["gamer", ["gaming-ids"]],
    ["more", ["about-me", "booking", "contact-me"]],
  ]);
  // A section in two turned-on types shows in both groups; empty groups are left out.
  const both = groupProfileMenuSections(visible.filter((section) => section.id === "projects"), ["professional", "student", "gamer"]);
  assert.deepEqual(both.map((group) => group.key), ["professional", "student"]);
  const menu = buildProfileMenuGroups("casey", { profileType: "gamer" }, visible);
  assert.deepEqual(menu.map((group) => group.label), ["Gamer", "More"]);
  assert.equal(menu[0]!.links[0]!.href, "/card/casey/gaming-ids");
  assert.deepEqual(buildProfileMenuGroups("casey", null, []), []);
});

test("the public footer shows the menu instead of the logo, and Profile has the three toggles", () => {
  const page = source("../src/app/(public)/card/[slug]/page.tsx");
  const footer = page.slice(page.indexOf('<footer className="public-profile-footer">'), page.indexOf("</footer>"));
  assert.match(footer, /<ProfileMenu groups=\{buildProfileMenuGroups\(profile\.slug, profile\.identity, sections\)\} \/>/);
  assert.doesNotMatch(page, /TapbayanLogo/);
  assert.match(source("../src/components/profile/public-section-view.tsx"), /<ProfileMenu groups=/);
  const menu = source("../src/components/profile/profile-menu.tsx");
  assert.match(menu, /aria-haspopup="dialog"/);
  assert.match(menu, /<Menu aria-hidden="true"/);
  const form = source("../src/components/editor/profile-form.tsx");
  assert.match(form, /PROFILE_TYPES\.map\(\(type\) =>/);
  assert.match(form, /role="switch"/);
  assert.match(form, /setProfileTypeEnabled\(identity, type, event\.target\.checked\)/);
  assert.match(form, /Shown under your name/);
});
