import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { imageAdjustmentSchema, portfolioImageAdjustmentsSchema } from "../src/lib/validation/image-adjustment.ts";
import { didSocialPointerSwipe, normalizeSocialMarqueeScrollOffset } from "../src/lib/social-marquee.ts";
import { DEFAULT_IMAGE_ADJUSTMENT, normalizeImageAdjustment, parseImageAdjustmentJson } from "../src/types/image-adjustment.ts";
import { orderPortfolioItems } from "../src/types/portfolio.ts";
import { toProfileDraft, validateDraft } from "../src/components/owner/owner-types.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("social marquee pauses and distinguishes swipe movement from a tap", () => {
  assert.equal(didSocialPointerSwipe(10, 10, 17, 10), false);
  assert.equal(didSocialPointerSwipe(10, 10, 18, 10), true);
  assert.equal(didSocialPointerSwipe(10, 10, 13, 18), true);
  assert.equal(normalizeSocialMarqueeScrollOffset(650, 500), 150);
  assert.equal(normalizeSocialMarqueeScrollOffset(-20, 500), 480);
  assert.equal(normalizeSocialMarqueeScrollOffset(20, 0), 0);

  const component = source("../src/components/profile/social-marquee.tsx");
  const css = source("../src/styles/themes.css");
  assert.match(component, /is-touch-paused/);
  assert.match(component, /onClickCapture={preventSwipeClick}/);
  assert.match(component, /aria-hidden="true" inert/);
  assert.match(component, /tabIndex={clone \? -1 : 0}/);
  assert.match(css, /profile-social-marquee:hover/);
  assert.match(css, /animation-play-state: paused/);
  assert.match(css, /prefers-reduced-motion/);
});

test("portfolio projects are de-duplicated and featured items sort first stably", () => {
  const ordered = orderPortfolioItems([
    { id: "work-1", title: "First", featured: false },
    { id: "work-2", title: "Featured", featured: true },
    { id: "work-1", title: "Duplicate", featured: true },
    { id: "work-3", title: "Second featured", featured: true },
  ]);
  assert.deepEqual(ordered.map(({ id }) => id), ["work-2", "work-3", "work-1"]);
  assert.equal(ordered.length, 3);

  const grid = source("../src/components/profile/portfolio-grid.tsx");
  assert.match(grid, /View project/);
  assert.match(grid, /ProjectViewer project={selected}/);
  assert.match(grid, /images\.map\(/);
  assert.match(grid, /externalUrl/);
  assert.match(grid, /item\.description/);
});

test("photo adjustment values are bounded and persist as metadata without rewriting media", () => {
  assert.equal(imageAdjustmentSchema.safeParse({ x: 20, y: 80, zoom: 1.5 }).success, true);
  assert.equal(imageAdjustmentSchema.safeParse({ x: 101, y: 50, zoom: 1 }).success, false);
  assert.equal(imageAdjustmentSchema.safeParse({ x: 50, y: 50, zoom: 2.6 }).success, false);
  assert.deepEqual(normalizeImageAdjustment({ x: -1, y: 140, zoom: 4 }), { x: 0, y: 100, zoom: 2.5 });
  assert.deepEqual(parseImageAdjustmentJson(JSON.stringify({ x: 25, y: 70, zoom: 1.8 })), { x: 25, y: 70, zoom: 1.8 });
  assert.deepEqual(parseImageAdjustmentJson("invalid"), DEFAULT_IMAGE_ADJUSTMENT);
  assert.equal(portfolioImageAdjustmentsSchema.safeParse({ projectId: "project", adjustments: [{ imageId: "image", adjustment: { x: 50, y: 50, zoom: 1 } }] }).success, true);
  assert.equal(portfolioImageAdjustmentsSchema.safeParse({ projectId: "project", adjustments: [{ imageId: "image", adjustment: { x: 50, y: 50, zoom: 1 } }, { imageId: "image", adjustment: { x: 50, y: 50, zoom: 1 } }] }).success, false);

  const migration = source("../migrations/0013_image_adjustments.sql");
  const profileDb = source("../src/lib/db/profiles.ts");
  const portfolioDb = source("../src/lib/db/portfolio.ts");
  const portfolioRoute = source("../src/app/api/profiles/[id]/portfolio/route.ts");
  assert.match(migration, /ADD COLUMN profile_image_adjustment_json/);
  assert.match(migration, /ADD COLUMN cover_image_adjustment_json/);
  assert.match(migration, /ADD COLUMN adjustment_json/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|DELETE FROM/i);
  assert.match(profileDb, /JSON\.stringify\(input\.profileImageAdjustment\)/);
  assert.match(profileDb, /JSON\.stringify\(input\.coverImageAdjustment\)/);
  assert.match(portfolioDb, /UPDATE portfolio_project_images SET adjustment_json/);
  assert.match(portfolioRoute, /Portfolio edits must be saved with the owner profile/);

  const editor = source("../src/components/editor/photo-adjustment-editor.tsx");
  assert.match(editor, /onPointerDown={startDrag}/);
  assert.match(editor, /type="range"/);
  assert.match(editor, /Public crop preview/);
  assert.match(editor, /Reset/);
});

test("booking editor validates external links and public presentation hides invalid destinations", () => {
  const booking = source("../src/components/editor/booking-editor.tsx");
  const profileValidation = source("../src/lib/validation/profile.ts");
  const ownerTypes = source("../src/components/owner/owner-types.ts");
  const bookingButton = source("../src/components/profile/booking-button.tsx");
  const ownerProfileRoute = source("../src/app/api/owner/profile/route.ts");
  const draft = toProfileDraft({
    slug: "booking-test",
    name: "Alex Santos",
    title: "Consultant",
    business: "Santos Studio",
    bio: "",
    phone: "",
    email: "alex@example.com",
    industry: "freelancer",
    socials: [],
    portfolio: [],
    cta: { label: "Book a Consultation", url: "https://calendly.com/alex" },
  });
  draft.ctaEnabled = true;
  assert.equal(validateDraft(draft).ctaUrl, undefined);
  draft.cta = { label: "Book", url: "javascript:alert(1)" };
  assert.match(validateDraft(draft).ctaUrl ?? "", /http:\/\/ or https:\/\//);
  draft.ctaEnabled = false;
  assert.equal(validateDraft(draft).ctaUrl, undefined);

  assert.match(ownerTypes, /Book a Consultation/);
  assert.match(ownerTypes, /if \(draft\.ctaEnabled\)/);
  assert.match(ownerTypes, /validateUrl\(draft\.cta\?\.url/);
  assert.doesNotMatch(booking, /previewValid|owner-booking-preview/);
  assert.match(booking, /onToggle/);
  assert.match(booking, /Booking page address/);
  assert.doesNotMatch(booking, /Public preview/);
  assert.equal(profileValidation.includes("Use a public http:// or https:// booking URL."), true);
  assert.match(bookingButton, /if \(!isValidPublicCta\(cta\)\) return null/);
  assert.match(bookingButton, /href={cta\.url}/);
  assert.match(ownerProfileRoute, /requireOwnerRequest/);
});
