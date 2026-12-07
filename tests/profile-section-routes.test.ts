import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { profileSectionPath, resolveProfileSection } from "../src/lib/profile-section-routes.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "../src/types/profile-sections.ts";
import type { PublicProfile } from "../src/types/profile.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

function populatedProfile(): PublicProfile {
  const sectionsConfig = createDefaultSectionConfig();
  sectionsConfig.sections.find((section) => section.id === "gallery")!.enabled = true;
  sectionsConfig.sections.push({ id: "custom-StudioNotes01", type: "custom", title: "Studio Notes", icon: "star", enabled: true, order: sectionsConfig.sections.length });
  return {
    slug: "casey", name: "Casey Santos", title: "Designer", business: "Casey Studio", bio: "A public introduction.",
    phone: "+639171234567", email: "casey@example.com", industry: "default", socials: [],
    portfolio: [{ id: "project-a", title: "Identity", category: "Brand", description: "A visual identity." }],
    galleryPreview: [{ id: "photo-a", albumId: "album-a", imageUrl: "/api/media/profiles/card/gallery/a.jpg", caption: "", width: 1600, height: 1000 }],
    cta: { label: "Book a call", url: "https://example.com/book" }, sectionsConfig,
    sectionContent: {
      ...createEmptySectionContent(),
      experience: [{ id: "job-a", position: "Designer", company: "Studio", startDate: "2022-01", endDate: null, current: true, description: "" }],
      highlights: [{ id: "highlight-a", title: "Feature", description: "Featured work." }],
      education: [{ id: "school-a", school: "University", program: "Design", startDate: "2018-01", endDate: "2021-01", description: "" }],
      achievements: [{ id: "award-a", title: "Award", description: "Recognition." }],
      testimonials: [{ id: "quote-a", name: "Client", relationship: "Founder", text: "Excellent work." }],
      products: [{ id: "product-a", name: "Template", description: "Editable." }],
      businessHours: [{ day: "monday", closed: true, opens: null, closes: null }],
      location: { address: "Makati" },
      customSections: [{ id: "custom-StudioNotes01", text: "Notes.", links: [] }],
    },
    skills: [{ name: "Design", specialization: "Brand" }], certifications: [{ title: "Certificate", issuer: "Institute" }],
    businessName: "Casey Studio", businessDescription: "Independent studio", businessServices: [{ title: "Identity", description: "" }], businessLinks: [],
    resume: { fileName: "casey.pdf", title: "CV", isPublic: true },
  };
}

test("all populated built-in and custom section IDs resolve to shareable stable paths", () => {
  const profile = populatedProfile();
  const ids = ["about-me", "projects", "skills", "experience", "highlights", "work-services", "education", "certifications", "achievements", "testimonials", "resume-cv", "products", "business-hours", "location", "booking", "contact-me", "gallery", "custom-StudioNotes01"];
  for (const id of ids) assert.equal(resolveProfileSection(profile, id, { projects: true })?.id, id);
  assert.equal(profileSectionPath("casey", "about-me"), "/card/casey/about-me");
  assert.equal(profileSectionPath("casey", "gallery"), "/card/casey#gallery");
  assert.equal(profileSectionPath("casey", "custom-StudioNotes01"), "/card/casey/custom-StudioNotes01");
});

test("display renames and ordering do not alter stable section URLs", () => {
  const profile = populatedProfile();
  const item = profile.sectionsConfig!.sections.find((entry) => entry.id === "experience")!;
  const originalPath = profileSectionPath(profile.slug, item.id);
  item.title = "Career History";
  item.order = 0;
  assert.equal(resolveProfileSection(profile, "experience")?.label, "Career History");
  assert.equal(profileSectionPath(profile.slug, item.id), originalPath);
});

test("unknown, disabled, and empty section identifiers do not resolve", () => {
  const profile = populatedProfile();
  assert.equal(resolveProfileSection(profile, "not-a-section"), null);
  profile.sectionsConfig!.sections.find((entry) => entry.id === "experience")!.enabled = false;
  assert.equal(resolveProfileSection(profile, "experience"), null);
  assert.equal(resolveProfileSection({ ...profile, bio: "" }, "about-me"), null);
  assert.equal(resolveProfileSection({ ...profile, resume: { ...profile.resume!, isPublic: false } }, "resume-cv"), null);
  assert.equal(resolveProfileSection({ ...profile, portfolio: [] }, "projects", { projects: false }), null);
});

test("main profile renders all enabled public sections while dedicated routes remain shareable", () => {
  const main = read("../src/app/(public)/card/[slug]/page.tsx");
  const route = read("../src/app/(public)/card/[slug]/[section]/page.tsx");
  const loader = read("../src/lib/public-profile-page.ts");
  assert.match(main, /<ProfileSectionContent profile=\{profile\} vcardUrl=\{vcardUrl\}/);
  assert.doesNotMatch(main, /ProfileSectionNavigation/);
  assert.match(loader, /listPortfolioProjects\(profile\.id\)/);
  assert.match(loader, /shouldLoadProjects \? listPortfolioProjects/);
  assert.match(loader, /options\.checkProjects !== false/);
  assert.match(loader, /section\.id === "projects" && section\.enabled/);
  assert.match(loader, /!projectsSectionEnabled \|\| options\.checkProjects === false/);
  assert.match(route, /notFound\(\)/);
  assert.match(route, /resolveProfileSection\(profile, sectionId/);
  assert.match(route, /alternates: \{ canonical \}/);
  assert.match(route, /section\.type === "about-me" \? profile\.bio/);
});

test("dedicated section routes filter to one section and dashboard has no profile preview", () => {
  const renderer = read("../src/components/profile/profile-section-content.tsx");
  assert.match(renderer, /sections\.filter\(\(section\) => section\.id === sectionId\)/);
  assert.doesNotMatch(read("../src/components/owner/owner-dashboard.tsx"), /LiveCardPreview|Live preview|Preview unsaved changes/);
  assert.match(renderer, /<SectionReveal key=\{section\.id\}>/);
  const reveal = read("../src/components/profile/section-reveal.tsx");
  assert.match(reveal, /prefers-reduced-motion: reduce/);
  assert.match(reveal, /observer\.unobserve\(container\)/);
  assert.match(reveal, /data-editorial-reveal="idle"/);
  const portfolio = read("../src/components/profile/portfolio-grid.tsx");
  assert.match(portfolio, /loading="lazy"/);
});

test("public portfolio, business logo, and resume media honor section visibility with owner access retained", () => {
  const media = read("../src/app/api/media/[...key]/route.ts");
  const portfolioApi = read("../src/app/api/profiles/[id]/portfolio/route.ts");
  const resume = read("../src/app/api/resume/[...key]/route.ts");
  assert.match(media, /isProfileSectionEnabled\(profile, "projects"\)/);
  assert.match(media, /isProfileSectionEnabled\(profile, "work-services"\)/);
  assert.match(media, /requireOwnerRequest\(_request, profile\.cardId\)/);
  assert.match(portfolioApi, /if \(!projectsEnabled && !isOwner\).*projects: \[\]/);
  assert.match(portfolioApi, /requireOwnerRequest\(request, profile\.cardId\)/);
  assert.match(resume, /!isProfileSectionEnabled\(profile, "resume-cv"\)/);
  assert.match(resume, /requireOwnerRequest\(request, profile\.cardId\)/);
});

test("main profile compatibility redirects old section anchors to their stable route", () => {
  const component = read("../src/components/profile/legacy-section-hash-redirect.tsx");
  assert.match(component, /sectionIds\.includes\(id\)/);
  assert.match(component, /router\.replace\(`\/card\/\$\{encodeURIComponent\(slug\)\}\/\$\{encodeURIComponent\(id\)\}`\)/);
});
