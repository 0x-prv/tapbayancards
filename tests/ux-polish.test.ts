import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { normalizeDraftInput, normalizeWebAddress, toProfileDraft, validateDraft } from "../src/components/owner/owner-types.ts";
import { demoProfile } from "../src/lib/demo-profile.ts";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const globals = read("src/app/globals.css");
const themes = read("src/styles/themes.css");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(tsx?|css)$/.test(name) ? [path] : [];
  });
}

test("Postel's law: web addresses typed without https:// get it added", () => {
  assert.equal(normalizeWebAddress("calendly.com/bea"), "https://calendly.com/bea");
  assert.equal(normalizeWebAddress("  www.studio.ph  "), "https://www.studio.ph");
  assert.equal(normalizeWebAddress("shop.example.com:8080/menu?x=1"), "https://shop.example.com:8080/menu?x=1");
  assert.equal(normalizeWebAddress("//cdn.example.com/a"), "https://cdn.example.com/a");
  assert.equal(normalizeWebAddress("https://calendly.com/bea"), "https://calendly.com/bea");
  assert.equal(normalizeWebAddress("http://old.site"), "http://old.site");
  assert.equal(normalizeWebAddress("mailto:bea@example.com"), "mailto:bea@example.com");
  // Not a web address: left for the normal checks to reject with their message.
  assert.equal(normalizeWebAddress("my booking page"), "my booking page");
  assert.equal(normalizeWebAddress("javascript:alert(1)"), "javascript:alert(1)");
  assert.equal(normalizeWebAddress(""), "");
});

test("Postel's law: the editor forgives stray spaces and a missing https:// before it checks and saves", () => {
  const base = toProfileDraft(demoProfile as never);
  const draft = { ...base, email: " bea@example.com ", phone: " 0917 123 4567 ", ctaEnabled: true, cta: { label: "Book", url: "calendly.com/bea" }, businessWebsite: "studio.ph", businessLinks: [{ label: "Shop", url: "shopee.ph/bea" }] };
  assert.ok(validateDraft(draft).ctaUrl, "unnormalized CTA URL is still rejected by the checker itself");
  const normalized = normalizeDraftInput(draft);
  assert.equal(normalized.email, "bea@example.com");
  assert.equal(normalized.phone, "0917 123 4567");
  assert.equal(normalized.cta?.url, "https://calendly.com/bea");
  assert.equal(normalized.businessWebsite, "https://studio.ph");
  assert.equal(normalized.businessLinks[0].url, "https://shopee.ph/bea");
  const errors = validateDraft(normalized);
  assert.equal(errors.email, undefined);
  assert.equal(errors.ctaUrl, undefined);
  assert.equal(errors.businessDetails, undefined);
  // Nothing to clean: the same object comes back, so React state is untouched.
  assert.equal(normalizeDraftInput(normalized), normalized);
  // A trailing space from the phone keyboard no longer blocks saving.
  assert.equal(validateDraft({ ...normalized, email: "bea@example.com " }).email, undefined);

  const dashboard = read("src/components/owner/owner-dashboard.tsx");
  assert.match(dashboard, /function handleSave\(\) \{\s*const normalizedDraft = normalizeDraftInput\(draft\);[\s\S]*?return saveDraft\(normalizedDraft\);/);
  assert.match(dashboard, /async function saveDraft\(draft: ProfileDraft\)/);
});

test("Dynamic viewport: no full-height screen uses vh or min-h-screen", () => {
  for (const file of sourceFiles("src")) {
    const text = readFileSync(file, "utf8").replace(/@keyframes christmas-snowfall[^\n]*/g, "");
    assert.doesNotMatch(text, /min-h-screen|h-screen\b|100vh/, `${file} should use dvh`);
  }
  assert.match(read("src/app/(public)/nfc/[cardId]/[secret]/page.tsx"), /<main className="min-h-dvh /);
});

test("Motion: new movement is opt-in for people who allow motion, with eased, short timings", () => {
  const motionBlock = globals.slice(globals.indexOf("@media (prefers-reduced-motion: no-preference) {"));
  assert.match(motionBlock, /\.icon-swap \{ animation: ux-icon-swap-in 200ms var\(--motion-ease\)/);
  assert.match(motionBlock, /\.form-input\[aria-invalid="true"\] \{ animation: ux-shake 320ms/);
  assert.match(globals, /@keyframes ux-icon-swap-in \{ from \{ opacity: 0; filter: blur\(4px\); transform: scale\(\.8\); \}/);
  assert.match(globals, /\.btn:active:not\(:disabled\) \{ transform: translateY\(1px\) scale\(\.98\); \}/);
  const sheets = themes.slice(themes.indexOf("/* UX polish (Tapbayan)"));
  assert.match(sheets, /^@media \(prefers-reduced-motion: no-preference\) \{\n  \.payment-dialog\[open\], \.contact-exchange-dialog\[open\] \{ animation: ux-sheet-up 280ms var\(--motion-ease\)/m);
  assert.match(sheets, /\.profile-status-dialog, \.profile-viewer-panel \{ animation: ux-sheet-up 280ms/);
  assert.match(themes, /\.profile-section-reveal\[data-editorial-reveal="enter"\] \{ animation: var\(--motion-slow, \.34s\) var\(--motion-ease, [^)]*\)\) backwards profile-editorial-reveal; \}/);
  assert.doesNotMatch(themes, /\.46s cubic-bezier/);
  // Global reduced-motion rule is still there as the safety net.
  assert.match(globals, /@media \(prefers-reduced-motion: reduce\) \{\n  html \{ scroll-behavior: auto; \}/);
});

test("Blurred icon swaps: copy buttons blur the check mark in", () => {
  assert.match(read("src/components/profile/gaming-ids.tsx"), /<Check key="copied" className="icon-swap" aria-hidden="true" size=\{15\} \/>/);
  assert.match(read("src/components/admin/copy-button.tsx"), /<Check key="success" className="icon-swap" size=\{14\} \/>/);
  assert.match(read("src/components/owner/owner-dashboard.tsx"), /\{copied \? <Check key="copied" className="icon-swap" aria-hidden="true" size=\{15\} \/> : <Copy key="copy"/);
});

test("Bigger hit areas: small links reach 44px without changing their look", () => {
  const header = read("src/components/layout/site-header.tsx");
  assert.equal(header.match(/className="hit-area flex min-h-8 shrink-0 items-center"/g)?.length, 3);
  assert.match(globals, /\.hit-area:before \{ position: absolute; inset: -6px 0; content: ""; \}/);
  assert.match(themes, /\.profile-business-links a:before, \.profile-resume-actions a:before, \.profile-editorial-card a:before \{ position: absolute; inset: -2px 0; content: ""; \}/);
  assert.match(themes, /\.owner-help-item summary:before \{ position: absolute; inset: -8px 0; content: ""; \}/);
});

test("Masked edges: sideways scrollers fade only where there is more to scroll", () => {
  assert.match(globals, /@supports \(animation-timeline: scroll\(\)\) \{\n  \.scroll-fade-x, \.profile-swipe-rail, \.profile-category-filter \{/);
  assert.match(globals, /animation-timeline: scroll\(self inline\);/);
  assert.match(globals, /@property --scroll-fade-end \{ syntax: "<length>"; inherits: false; initial-value: 0px; \}/);
  assert.match(read("src/components/layout/site-header.tsx"), /content-shell scroll-fade-x flex gap-5 overflow-x-auto/);
});

test("Concentric radius and overall appeal: rounded-tap radii exist and the card mockup's inner frame fits its outer corner", () => {
  for (const size of ["sm", "md", "lg", "xl"]) assert.match(globals, new RegExp(`--radius-tap-${size}: var\\(--radius-${size}\\);`));
  // Outer card is 28px (rounded-tap-xl); inner frame sits 16px in (20px from sm up): 28 - 16 = 12, 28 - 20 = 8.
  assert.match(read("src/app/page.tsx"), /absolute inset-4 rounded-\[12px\] border border-white\/10 sm:inset-5 sm:rounded-\[8px\]/);
});

test("Multiply blending, alpha borders and dark mode depth", () => {
  assert.match(read("src/components/profile/business-services.tsx"), /<span className="profile-business-logo-frame"><img className="profile-business-logo"/);
  assert.match(themes, /\.profile-business-logo-frame \.profile-business-logo \{[^}]*mix-blend-mode: multiply; \}/);
  assert.match(themes, /\.public-profile-page--dark \.profile-business-logo-frame \.profile-business-logo \{ mix-blend-mode: normal; \}/);
  assert.match(themes, /box-shadow: inset 0 0 0 1px rgb\(0 0 0 \/ \.06\)/);
  assert.match(themes, /\.manage-theme\[data-manage-theme="dark"\] \.profile-status-dialog \{ border-top-color: rgb\(255 255 255 \/ \.12\); \}/);
});
