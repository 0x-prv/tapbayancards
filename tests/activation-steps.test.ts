import test from "node:test";
import assert from "node:assert/strict";
import {
  canSubmitClaim,
  getFirstInvalidStep,
  validateActivationForm,
  validateActivationStep,
} from "../src/components/owner/activation-steps.ts";
import { SOCIAL_PLATFORMS } from "../src/types/social.ts";
import type { ProfileDraft } from "../src/components/owner/owner-types.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "../src/types/profile-sections.ts";

function draft(overrides: Partial<ProfileDraft> = {}): ProfileDraft {
  return {
    slug: "",
    name: "Alex Santos",
    title: "Creative Director",
    business: "Santos Studio",
    bio: "A short introduction.",
    phone: "",
    email: "alex@example.com",
    industry: "freelancer",
    profilePhotoStyle: "classic-circle",
    profilePhotoShape: "circle",
    profilePhotoSoftFade: false,
    profileImageAdjustment: { x: 50, y: 50, zoom: 1 },
    coverImageAdjustment: { x: 50, y: 50, zoom: 1 },
    socials: SOCIAL_PLATFORMS.map((platform) => ({ platform, url: "", enabled: false })),
    portfolio: [],
    gallery: [],
    skills: [],
    certifications: [],
    businessName: "",
    businessDescription: "",
    businessWebsite: "",
    businessServices: [],
    receivePayments: { enabled: false, methods: [] },
    profileStatus: { enabled: false, type: null, text: "", icon: "briefcase", duration: "24-hours", expiresAt: null, changed: false, music: { enabled: false, title: "", artist: "", url: "" } },
    businessLinks: [],
    sectionsConfig: createDefaultSectionConfig(),
    sectionContent: createEmptySectionContent(),
    ctaEnabled: false,
    ...overrides,
  };
}

test("activation navigation stops at the first invalid step", () => {
  assert.equal(getFirstInvalidStep(draft(), false), 1);
  // Full name, profession and company are optional, so a blank name no longer stops step 2.
  assert.equal(getFirstInvalidStep(draft({ name: "", title: "", business: "" }), true), 4);
  assert.equal(getFirstInvalidStep(draft({ email: "" }), true), 3);
  assert.equal(getFirstInvalidStep(draft(), true), 4);
});

test("activation validation keeps contact and social errors specific", () => {
  const withSocial = draft({
    phone: "1".repeat(41),
    socials: SOCIAL_PLATFORMS.map((platform) => platform === "website" ? { platform, url: "not-a-url", enabled: true } : { platform, url: "", enabled: false }),
    ctaEnabled: true,
    cta: { label: "", url: "" },
  });
  const errors = validateActivationStep(withSocial, true, 3);

  assert.equal(errors.phone, "Keep the phone number to 40 characters or fewer.");
  assert.equal(errors.socials?.website, "Enter a valid URL, including https://.");
  assert.equal(errors.ctaLabel, "Add a label for your call to action.");
  assert.equal(errors.ctaUrl, "Add a destination URL.");
});

test("full validation requires possession and the existing email contract", () => {
  const errors = validateActivationForm(draft({ email: "" }), false);

  assert.equal(errors.possession, "Confirm that you have physical possession of this card.");
  assert.equal(errors.email, "Email address is required for activation.");
});

test("claim submission is locked while submitting or after success", () => {
  assert.equal(canSubmitClaim("idle"), true);
  assert.equal(canSubmitClaim("error"), true);
  assert.equal(canSubmitClaim("submitting"), false);
  assert.equal(canSubmitClaim("success"), false);
});
