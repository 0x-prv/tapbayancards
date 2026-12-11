import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("shared application design tokens retain accessible reduced-motion support", () => {
  const css = source("../src/app/globals.css");
  assert.match(css, /--background:\s*#faf8f2/i);
  assert.match(css, /prefers-reduced-motion/);
});

test("shared home navigation and owner editor remain guarded", () => {
  const header = source("../src/components/layout/site-header.tsx");
  const ownerPage = source("../src/app/(owner)/my-card/page.tsx");
  assert.match(header, /isOwner \? <Link href="\/my-card"/);
  assert.match(header, /showHomeNavigation/);
  assert.match(ownerPage, /getOwnerPageSession/);
  assert.match(ownerPage, /if \(!session\) redirect\("\/"\)/);
});

test("public card uses the active dynamic route and emits owner controls only after server session verification", () => {
  const route = source("../src/app/(public)/card/[slug]/page.tsx");
  const profileLoader = source("../src/lib/public-profile-page.ts");
  const header = source("../src/components/profile/public-card-header.tsx");
  const profileSections = source("../src/lib/profile-sections.ts");
  assert.match(route, /getOptionalOwnerPageSession/);
  assert.match(route, /matchesOwnerCard\(\(await getOptionalOwnerPageSession\(\)\)\?\.cardId, loaded\.cardId\)/);
  assert.match(route, /<PublicProfileView key=\{.*\} isOwner=\{isOwner\}/);
  assert.match(profileSections, /ownerCardId === profileCardId/);
  assert.doesNotMatch(route, /A shared introduction starts here/);
  assert.doesNotMatch(route, /ProfileBackground/);
  assert.match(profileLoader, /coverImageUrl: profile\.coverImageUrl/);
  assert.match(header, /isOwner \? \(/);
  assert.match(header, /EDITOR_SECTIONS/);
  assert.match(header, /isOwner \? \(/);
  assert.match(header, /method: "PATCH"/);
  assert.match(header, /appearanceMode: nextAppearance/);
  assert.match(header, /navigator\.share/);
  assert.match(header, /navigator\.clipboard\.writeText/);
  assert.match(header, /window\.location\.origin.*\/card\//);
  assert.doesNotMatch(header, /secret|activationToken|editToken/i);
});

test("public profile uses solid light and dark cards with industry art confined to the cover", () => {
  const css = source("../src/styles/themes.css");
  const profile = source("../src/components/profile/profile-header.tsx");
  const loading = source("../src/app/(public)/card/[slug]/loading.tsx");
  assert.match(css, /--profile-page:\s*#f1f2f4/);
  assert.match(css, /--profile-page:\s*#111214/);
  assert.match(css, /background: var\(--profile-surface\)/);
  assert.doesNotMatch(css, /background:\s*linear-gradient/);
  const publicProfileStyles = css.slice(0, css.indexOf(".manage-editor-page"));
  assert.doesNotMatch(publicProfileStyles, /backdrop-filter/);
  assert.match(css, /\.owner-save-bar-mobile \.owner-save-bar[^}]*background: var\(--profile-surface\)/);
  assert.doesNotMatch(css, /\.owner-save-bar-mobile \.owner-save-bar[^}]*backdrop-filter/);
  assert.match(css, /\.profile-photo--soft-fade \.profile-photo-image \{[^}]*mask-image:/);
  assert.match(profile, /ProfileCoverImage/);
  assert.match(loading, /public-profile-page--light/);
  assert.match(loading, /public-profile-panel/);
  assert.doesNotMatch(loading, /profile-hero-shell|Opening the latest profile details/);
  assert.match(css, /position: fixed/); // only the accessible project detail viewer is fixed
  assert.equal(existsSync(new URL("../src/components/profile/profile-background.tsx", import.meta.url)), false);
});

test("public profiles use circular social links and keep portfolio controls accessible", () => {
  const social = source("../src/components/profile/social-links.tsx");
  const marquee = source("../src/components/profile/social-marquee.tsx");
  const socialIcons = source("../src/components/profile/social-icon-links.tsx");
  const portfolio = source("../src/components/profile/portfolio-grid.tsx");
  const css = source("../src/styles/themes.css");
  assert.match(social, /<SocialIconLinks/);
  assert.match(socialIcons, /normalizeSocialUrl/);
  assert.match(socialIcons, /isWebSocialUrl\(destination\) \? \{ target: "_blank", rel: "noopener noreferrer" \}/);
  assert.match(css, /\.profile-social-icon-link[^\{]*\{[^}]*border-radius:\s*50%/);
  assert.match(marquee, /react-icons\/fa6/);
  assert.match(marquee, /aria-hidden="true" inert/);
  assert.match(marquee, /onPointerDown=.*onPointerMove=/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(portfolio, /orderPortfolioItems/);
  assert.match(portfolio, /<SwipeRail/);
  assert.match(portfolio, /image\?\.imageUrl/);
  assert.match(portfolio, /role="dialog" aria-modal="true"/);
});
