import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getProfileNavigationSections, filterPublicProfileSections } from "../src/lib/profile-sections.ts";
import { ownerProfileUpdateSchema } from "../src/lib/validation/owner.ts";
import { profileSectionContentSchema, profileSectionsConfigSchema } from "../src/lib/validation/profile-sections.ts";
import { createDefaultSectionConfig, createEmptySectionContent, moveSectionEntry, PROFILE_SECTION_REGISTRY, PROFILE_SECTION_ICONS, type ProfileSectionsConfig } from "../src/types/profile-sections.ts";
import { serializeLivePublicProfile } from "../src/lib/db/public-profile.ts";
import { toProfileDraft, validateDraft } from "../src/components/owner/owner-types.ts";
import type { ProfileRecord } from "../src/types/database.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const defaultConfig = createDefaultSectionConfig();

function makeProfile(overrides: Record<string, unknown> = {}) {
  return {
    slug: "casey", name: "Casey Santos", title: "Designer", business: "Casey Studio", bio: "A short public introduction.",
    phone: "+639171234567", email: "casey@example.com", industry: "default", socials: [], portfolio: [{ id: "work-one", title: "Project One", category: "Design", description: "" }],
    skills: [{ name: "Brand design", specialization: "Identity" }], certifications: [{ title: "Certificate", issuer: "Institute" }],
    businessName: "Casey Studio", businessDescription: "Independent studio", businessServices: [{ title: "Brand identity", description: "" }], businessLinks: [], businessWebsite: "", businessLogoUrl: undefined,
    resume: { fileName: "casey.pdf", title: "CV", isPublic: true }, cta: { label: "Book a call", url: "https://example.com/book" },
    sectionsConfig: defaultConfig, sectionContent: createEmptySectionContent(), ...overrides,
  } as Parameters<typeof getProfileNavigationSections>[0];
}

test("the typed registry defines all supported built-in sections and stable defaults", () => {
  assert.equal(PROFILE_SECTION_REGISTRY.length, 19);
  assert.deepEqual(PROFILE_SECTION_REGISTRY.map((section) => section.type), ["about-me", "projects", "skills", "experience", "highlights", "work-services", "education", "certifications", "achievements", "testimonials", "resume-cv", "products", "business-hours", "location", "booking", "contact-me", "gallery", "gaming-ids", "reviews"]);
  assert.equal(PROFILE_SECTION_ICONS.includes("star"), true);
  assert.equal(defaultConfig.version, 1);
  assert.equal(defaultConfig.sections.length, 19);
  assert.deepEqual(defaultConfig.sections.map((section) => section.order), Array.from({ length: 19 }, (_, index) => index));
  assert.equal(defaultConfig.sections.every((section) => section.id === section.type && section.enabled === (section.type !== "gallery" && section.type !== "reviews")), true);
});

test("content entry reordering moves items without mutating draft arrays or crossing boundaries", () => {
  const entries = ["first", "second", "third"];
  assert.deepEqual(moveSectionEntry(entries, 1, -1), ["second", "first", "third"]);
  assert.deepEqual(moveSectionEntry(entries, 1, 1), ["first", "third", "second"]);
  assert.deepEqual(moveSectionEntry(entries, 0, -1), entries);
  assert.deepEqual(entries, ["first", "second", "third"]);
});

test("owner save validation routes incomplete content and project entries back to their editors", () => {
  const profile = makeProfile() as Parameters<typeof toProfileDraft>[0];
  const draft = toProfileDraft(profile);
  draft.sectionContent = { ...createEmptySectionContent(), experience: [{ id: "exp-invalid", position: "Lead", company: "Studio", startDate: "2020-01", endDate: null, current: false, description: "" }] };
  draft.portfolio = [{ id: "draft-project-invalid", title: "", category: "Design", description: "", images: [] }];
  const errors = validateDraft(draft);
  assert.equal(errors.contentSection, "experience");
  assert.match(errors.content ?? "", /Experience: Add an end month/);
  assert.match(errors.portfolio ?? "", /project title/);
});

test("profiles without explicit configuration keep their available legacy navigation", () => {
  const profile = makeProfile({ sectionsConfig: undefined, sectionContent: undefined });
  assert.deepEqual(getProfileNavigationSections(profile).map((section) => section.id), ["about-me", "projects", "skills", "work-services", "certifications", "resume-cv", "booking", "contact-me"]);
});

test("Explore keeps configured order, custom labels, and icons while skipping disabled or empty content", () => {
  const profile = makeProfile();
  const config = structuredClone(profile.sectionsConfig!);
  config.sections.find((section) => section.id === "skills")!.order = -1;
  config.sections.find((section) => section.id === "skills")!.title = "Strengths";
  config.sections.find((section) => section.id === "skills")!.icon = "star";
  config.sections.find((section) => section.id === "work-services")!.enabled = false;
  profile.sectionsConfig = config;
  profile.skills = [{ name: " ", specialization: "" }];
  let sections = getProfileNavigationSections(profile);
  assert.equal(sections[0].id, "about-me");
  assert.equal(sections.some((section) => section.id === "skills"), false);
  profile.skills = [{ name: "Research", specialization: "" }];
  sections = getProfileNavigationSections(profile);
  assert.equal(sections[0].id, "skills");
  assert.equal(sections[0].label, "Strengths");
  assert.equal(sections[0].icon, "star");
  assert.equal(sections.some((section) => section.id === "work-services"), false);
});

test("owner section configuration validates unique IDs, stable built-in IDs, icon allowlists, and order", () => {
  assert.equal(profileSectionsConfigSchema.safeParse(defaultConfig).success, true);
  const duplicate = structuredClone(defaultConfig) as ProfileSectionsConfig;
  duplicate.sections[1] = { ...duplicate.sections[1], id: duplicate.sections[0].id };
  assert.equal(profileSectionsConfigSchema.safeParse(duplicate).success, false);
  const wrongStableId = structuredClone(defaultConfig) as ProfileSectionsConfig;
  wrongStableId.sections[0] = { ...wrongStableId.sections[0], id: "custom-about" as never };
  assert.equal(profileSectionsConfigSchema.safeParse(wrongStableId).success, false);
  const duplicateOrder = structuredClone(defaultConfig);
  duplicateOrder.sections[1].order = 0;
  assert.equal(profileSectionsConfigSchema.safeParse(duplicateOrder).success, false);
  const invalidIcon = structuredClone(defaultConfig);
  invalidIcon.sections[0].icon = "svg" as never;
  assert.equal(profileSectionsConfigSchema.safeParse(invalidIcon).success, false);
});

test("custom section create, rename, icon, and content IDs are matched and duplicates rejected", () => {
  const id = "custom-4Wq7a_Nx";
  const config = { ...defaultConfig, sections: [...defaultConfig.sections, { id, type: "custom", title: "Studio Notes", icon: "star", enabled: true, order: defaultConfig.sections.length }] };
  const content = { ...createEmptySectionContent(), customSections: [{ id, text: "Selected work and process.", links: [{ label: "Read more", url: "https://example.com/notes" }] }] };
  assert.equal(profileSectionsConfigSchema.safeParse(config).success, true);
  assert.equal(profileSectionContentSchema.safeParse(content).success, true);
  const base = { name: "Casey", title: "Designer", business: "Studio", bio: "", industry: "default", contact: { phone: "123", email: "casey@example.com" } };
  assert.equal(ownerProfileUpdateSchema.safeParse({ cardId: "card-a", profile: { ...base, sectionsConfig: config, sectionContent: content }, socialLinks: [] }).success, true);
  assert.equal(ownerProfileUpdateSchema.safeParse({ cardId: "card-a", profile: { ...base, sectionsConfig: config, sectionContent: createEmptySectionContent() }, socialLinks: [] }).success, false);
  assert.equal(profileSectionContentSchema.safeParse({ ...content, customSections: [content.customSections[0], content.customSections[0]] }).success, false);
  const tooMany = { ...defaultConfig, sections: [...defaultConfig.sections, ...Array.from({ length: 13 }, (_, i) => ({ id: `custom-${i}abcdefg`, type: "custom" as const, title: "Extra", icon: "star" as const, enabled: true, order: defaultConfig.sections.length + i }))] };
  assert.equal(profileSectionsConfigSchema.safeParse(tooMany).success, false);
});

test("new section content validates bounded fields, dates, business hours, and public URLs", () => {
  const valid = {
    ...createEmptySectionContent(),
    experience: [{ id: "exp-one", position: "Lead Designer", company: "Studio", startDate: "2020-02", endDate: null, current: true, description: "Leads a small team." }],
    education: [{ id: "edu-one", school: "University", program: "Design", startDate: "2015-01", endDate: "2019-12", description: "" }],
    highlights: [{ id: "high-one", title: "Featured work", description: "Published project", url: "https://example.com/work" }],
    achievements: [{ id: "ach-one", title: "Award", description: "Regional recognition", date: "2024-05-06" }],
    testimonials: [{ id: "quote-one", name: "Client", relationship: "Founder", text: "Excellent work." }],
    products: [{ id: "product-one", name: "Template", description: "Editable template", price: "₱900", url: "https://example.com/product" }],
    businessHours: [{ day: "monday" as const, closed: false, opens: "09:00", closes: "17:00" }, { day: "tuesday" as const, closed: true, opens: null, closes: null }],
    location: { address: "Makati City", mapUrl: "https://maps.example.com/place" },
  };
  assert.equal(profileSectionContentSchema.safeParse(valid).success, true);
  assert.equal(profileSectionContentSchema.safeParse({ ...valid, experience: [{ ...valid.experience[0], current: false }] }).success, false);
  assert.equal(profileSectionContentSchema.safeParse({ ...valid, experience: [{ ...valid.experience[0], startDate: "2024-12", endDate: "2022-01", current: false }] }).success, false);
  assert.equal(profileSectionContentSchema.safeParse({ ...valid, highlights: [{ ...valid.highlights[0], url: "javascript:alert(1)" }] }).success, false);
  assert.equal(profileSectionContentSchema.safeParse({ ...valid, businessHours: [{ day: "monday", closed: false, opens: "17:00", closes: "09:00" }] }).success, false);
  assert.equal(profileSectionContentSchema.safeParse({ ...valid, products: Array.from({ length: 31 }, (_, i) => ({ id: `product-${i}`, name: "Item", description: "" })) }).success, false);
  assert.equal(profileSectionContentSchema.safeParse({ ...createEmptySectionContent(), location: { address: "", mapUrl: "https://maps.example.com/place" } }).success, true);
  assert.equal(profileSectionContentSchema.safeParse({ ...createEmptySectionContent(), location: { address: "", mapUrl: "" } }).success, false);
});

test("disabled and empty sections are hidden and their content is stripped from public profiles", () => {
  const config = structuredClone(defaultConfig);
  config.sections = config.sections.map((section) => section.id === "about-me" || section.id === "skills" || section.id === "experience" ? { ...section, enabled: false } : section);
  const profile = makeProfile({ sectionsConfig: config, sectionContent: { ...createEmptySectionContent(), experience: [{ id: "exp-one", position: "Manager", company: "Hidden Co", startDate: "2022-01", endDate: "2023-01", current: false, description: "Private until enabled." }] } });
  const filtered = filterPublicProfileSections(profile);
  assert.equal(filtered.bio, "");
  assert.deepEqual(filtered.skills, []);
  assert.deepEqual(filtered.sectionContent?.experience, []);
  assert.equal(getProfileNavigationSections(profile).some((section) => section.id === "experience"), false);
  assert.equal(getProfileNavigationSections(makeProfile({ sectionContent: createEmptySectionContent(), cta: undefined })).some((section) => section.id === "products"), false);
});

test("business hours with no usable schedule are omitted while closed days remain meaningful", () => {
  const content = { ...createEmptySectionContent(), businessHours: [{ day: "monday" as const, closed: false, opens: null, closes: null }] };
  assert.equal(getProfileNavigationSections(makeProfile({ sectionContent: content })).some((section) => section.id === "business-hours"), false);
  content.businessHours[0] = { day: "monday", closed: true, opens: null, closes: null };
  assert.equal(getProfileNavigationSections(makeProfile({ sectionContent: content })).some((section) => section.id === "business-hours"), true);
});

test("a map-only location remains visible and renders its safe directions link", () => {
  const profile = makeProfile({ sectionContent: { ...createEmptySectionContent(), location: { address: "", mapUrl: "https://maps.example.com/place" } } });
  assert.equal(getProfileNavigationSections(profile).some((section) => section.id === "location"), true);
  assert.match(read("../src/components/profile/profile-section-content.tsx"), /location\?\.address\.trim\(\)[\s\S]*Open directions/);
});

test("public API serialization exposes only enabled section presentation and content, while keeping resume private", () => {
  const settings = structuredClone(defaultConfig);
  settings.sections = settings.sections.map((section) => section.id === "about-me" || section.id === "experience" || section.id === "resume-cv" ? { ...section, enabled: false } : section);
  const record = {
    id: "profile-id", cardId: "card-id", slug: "casey", name: "Casey", title: "Designer", business: "Studio", bio: "Hidden intro", phone: "123", email: "casey@example.com", industry: "default",
    profileImageUrl: null, profileImageAdjustment: { x: 50, y: 50, zoom: 1 }, profilePhotoStyle: "classic-circle", coverImageUrl: null, coverImageAdjustment: { x: 50, y: 50, zoom: 1 }, professionCover: null,
    sectionsConfig: settings, sectionContent: { ...createEmptySectionContent(), experience: [{ id: "exp-one", position: "Lead", company: "Hidden Co", startDate: "2021-01", endDate: null, current: true, description: "Hidden section data." }] }, appearanceMode: "light", ctaLabel: null, ctaUrl: null, skills: [], certifications: [], businessName: "", businessDescription: "", businessLogoUrl: null, businessWebsite: null, businessServices: [], businessLinks: [], resume: { storageKey: "private/key", fileName: "cv.pdf", title: "Private CV", isPublic: false }, createdAt: "now", updatedAt: "now",
  } as unknown as ProfileRecord;
  const result = serializeLivePublicProfile({ profile: record, socialLinks: [], portfolio: [] });
  assert.equal(result.profile.bio, "");
  assert.deepEqual(result.profile.sectionContent?.experience, []);
  assert.equal(result.profile.sectionsConfig?.sections.some((section) => section.id === "experience" || section.id === "resume-cv"), false);
  assert.equal(result.profile.resume, null);
  assert.equal(JSON.stringify(result).includes("private/key"), false);
});

test("owner route authenticates the matching card and public page uses the shared live content renderer", () => {
  const route = read("../src/app/api/owner/profile/route.ts");
  const content = read("../src/components/profile/profile-section-content.tsx");
  assert.match(route, /requireOwnerRequest\(request, parsed\.data\.cardId\)/);
  assert.match(route, /saveOwnerProfile\(session\.cardId, parsed\.data\.profile/);
  assert.match(read("../src/components/owner/owner-dashboard.tsx"), /SaveBar/);
  assert.match(content, /getProfileNavigationSections\(profile\)/);
  assert.match(content, /selectedSections\.map\(\(section\)/);
  assert.match(content, /sectionId \? sections\.filter/);
  assert.match(content, /case "business-hours"/);
});
