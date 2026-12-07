import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { PublicProfile } from "../src/types/profile.ts";
import { getProfileNavigationSections, matchesOwnerCard } from "../src/lib/profile-sections.ts";

function profile(overrides: Partial<PublicProfile> = {}): PublicProfile {
  return {
    slug: "sample",
    name: "Alex Rivera",
    title: "Designer",
    business: "Studio",
    bio: "A short introduction.",
    phone: "+639171234567",
    email: "alex@example.com",
    industry: "default",
    socials: [],
    portfolio: [],
    ...overrides,
  };
}

test("profile navigation includes only sections with available public content", () => {
  const sections = getProfileNavigationSections(profile({
    portfolio: [{ id: "project-1", title: "Project", category: "Design", description: "Work sample" }],
    skills: [{ name: "Research", specialization: "User research" }],
    certifications: [{ title: "Certificate", issuer: "Institute" }],
    businessName: "Studio North",
    businessServices: [{ title: "Consulting", description: "Strategy" }],
    resume: { fileName: "resume.pdf", title: "Résumé", isPublic: true },
  }));

  assert.deepEqual(sections.map(({ label }) => label), [
    "About Me", "Projects", "Skills", "Work & Services", "Certifications", "Resume / CV", "Contact Me",
  ]);
});

test("empty content and private résumé do not produce navigation rows", () => {
  assert.deepEqual(getProfileNavigationSections(profile({
    bio: "  ", phone: "", email: "", resume: { fileName: "private.pdf", title: "Résumé", isPublic: false },
  })), []);
});

test("Manage visibility remains gated by the server verified profile owner match", () => {
  const route = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  const header = readFileSync(new URL("../src/components/profile/public-card-header.tsx", import.meta.url), "utf8");
  assert.equal(matchesOwnerCard("card-a", "card-a"), true);
  assert.equal(matchesOwnerCard("card-a", "card-b"), false);
  assert.equal(matchesOwnerCard(undefined, "card-a"), false);
  assert.match(route, /getOptionalOwnerPageSession\(\)/);
  assert.match(route, /matchesOwnerCard\(\(await getOptionalOwnerPageSession\(\)\)\?\.cardId, loaded\.cardId\)/);
  assert.match(header, /\{isOwner \? \(/);
});
