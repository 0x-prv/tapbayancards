import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canSubmitClaim, validateActivationForm } from "../src/components/owner/activation-steps.ts";
import { SOCIAL_PLATFORMS } from "../src/types/social.ts";
import type { ProfileDraft } from "../src/components/owner/owner-types.ts";
import { createDefaultSectionConfig, createEmptySectionContent } from "../src/types/profile-sections.ts";

const form = readFileSync(new URL("../src/components/owner/activation-form.tsx", import.meta.url), "utf8");
const setup = form.slice(form.indexOf("export function ActivationForm("), form.indexOf("function ActivationComplete("));

function draft(overrides: Partial<ProfileDraft> = {}): ProfileDraft {
  return {
    slug: "",
    name: "Alex Santos",
    title: "Creative Director",
    business: "",
    bio: "",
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

test("setup only needs an email; name and profession stay optional", () => {
  assert.deepEqual(validateActivationForm(draft()), {});
  assert.deepEqual(validateActivationForm(draft({ name: "", title: "" })), {});
  assert.equal(validateActivationForm(draft({ email: "" })).email, "Email address is required for activation.");
  assert.equal(validateActivationForm(draft({ email: "not-an-email" })).email, "Enter a valid email address.");
});

test("setup keeps the phone length limit", () => {
  assert.equal(validateActivationForm(draft({ phone: "1".repeat(41) })).phone, "Keep the phone number to 40 characters or fewer.");
  assert.equal(validateActivationForm(draft({ phone: "0917 123 4567" })).phone, undefined);
});

test("claim submission is locked while submitting or after success", () => {
  assert.equal(canSubmitClaim("idle"), true);
  assert.equal(canSubmitClaim("error"), true);
  assert.equal(canSubmitClaim("submitting"), false);
  assert.equal(canSubmitClaim("success"), false);
});

test("setup is one screen with name, profession, photo, email and phone", () => {
  assert.ok(setup.length > 0, "ActivationForm should exist");
  for (const id of ["activation-name", "activation-title", "activation-email", "activation-phone"]) {
    assert.match(setup, new RegExp(`id="${id}"`));
  }
  assert.match(setup, /<ProfilePhotoUpload /);
  assert.match(setup, /Activate my card/);
  // No step wizard, possession checkbox, review step or Manage-only fields on the setup screen.
  assert.doesNotMatch(form, /Continue\s*<ArrowRight|PossessionStep|ReviewStep|Activation progress|activation-possession|activation-bio|activation-business|activation-social|activation-cta|PhotoAdjustmentEditor/);
});

test("pressing Activate is the possession confirmation the claim API needs", () => {
  assert.match(setup, /confirmPossession: true/);
  assert.match(setup, /type="submit"/);
  assert.match(setup, /proof of possession/);
  // Manage-only fields still go out with their empty defaults so the claim contract is unchanged.
  assert.match(setup, /socialLinks: draft\.socials/);
  assert.match(setup, /cta: null/);
});
