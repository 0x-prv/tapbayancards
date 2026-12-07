import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("public Gallery is an inline swipe rail with no separate-view actions", () => {
  const component = read("../src/components/profile/profile-section-content.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(component, /galleryPreview \?\? \[\]/);
  assert.match(component, /if \(!photos\.length\) return null/);
  assert.match(component, /SwipeRail label=.*Swipe horizontally to browse photos/);
  assert.match(component, /photos\.length === 1 \? " profile-gallery-preview--single"/);
  assert.doesNotMatch(component, /profile-section-view-all|galleryHref|View all/i);
  assert.match(component, /className=\{`profile-gallery-preview/);
  assert.match(styles, /\.profile-swipe-rail\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(styles, /\.profile-gallery-preview-item \{[^}]*flex:\s*0 0 min\(76%, 320px\)/);
  assert.match(styles, /\.profile-gallery-preview--single \.profile-gallery-preview-item img/);
  assert.match(read("../src/lib/profile-sections.ts"), /galleryPreview: visible\.has\("gallery"\) \? \(profile\.galleryPreview \?\? \[\]\)\.slice\(0, 100\)/);
  assert.match(read("../src/lib/db/gallery.ts"), /ORDER BY a\.sort_order,a\.created_at,p\.sort_order,p\.created_at/);
  assert.doesNotMatch(read("../src/app/(public)/card/[slug]/[section]/page.tsx"), /GalleryExperience/);
});

test("social icons stay on one centered-or-scrollable row without page overflow", () => {
  const styles = read("../src/styles/themes.css");
  assert.match(styles, /\.profile-social-icons\s*\{[^}]*flex-wrap:\s*nowrap/);
  assert.match(styles, /\.profile-social-icons\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(styles, /\.profile-social-icons\s*\{[^}]*margin:\s*0 auto/);
  assert.match(styles, /\.profile-social-icons\s*\{[^}]*scrollbar-width:\s*none/);
  assert.match(styles, /\.profile-social-icon-link\s*\{[^}]*width:\s*48px;\s*height:\s*48px/);
});

test("optional quick actions retain adaptive rows and payment action outline", () => {
  const page = read("../src/app/(public)/card/[slug]/page.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(page, /profile-quick-actions--exchange/);
  assert.match(page, /profile-quick-actions--payments/);
  assert.match(styles, /profile-quick-actions--payments\.profile-quick-actions--exchange \.profile-save-contact,[\s\S]*?grid-column:\s*auto/);
  assert.match(styles, /\.profile-quick-actions--payments \.payment-trigger\s*\{[^}]*grid-column:\s*1 \/ -1/);
  assert.match(styles, /profile-quick-actions--payments \.payment-trigger\s*\{\s*border-color:\s*var\(--profile-action\);\s*background:\s*transparent;\s*color:\s*var\(--profile-action\)/);
});

test("Contact Me actions use one, two, or three balanced columns based on available methods", () => {
  const component = read("../src/components/profile/contact-actions.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(component, /profile-contact-links--\$\{contactActions\.length\}/);
  assert.match(styles, /\.profile-contact-links--1\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\)/);
  assert.match(styles, /\.profile-contact-links--2\s*\{\s*grid-template-columns:\s*repeat\(2/);
  assert.match(styles, /\.public-profile-page \.profile-contact-links\s*\{\s*grid-template-columns:\s*repeat\(3/);
});

test("product entries render compactly from available text and omit absent fields", () => {
  const component = read("../src/components/profile/profile-section-content.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(component, /profile-product-row/);
  assert.match(component, /item\.price\?\.trim\(\) \?/);
  assert.match(component, /item\.description\.trim\(\) \?/);
  assert.match(component, /href \? <a className="profile-product-action"/);
  assert.match(styles, /\.profile-product-row\s*\{[^}]*display:\s*flex/);
  assert.doesNotMatch(styles, /\.profile-product-card\s*\{[^}]*min-height:\s*140px/);
});

