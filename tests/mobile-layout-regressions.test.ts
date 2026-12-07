import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Manage overview keeps saved profile crop framing inside its square thumbnail", () => {
  const dashboard = read("../src/components/owner/owner-dashboard.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(dashboard, /owner-overview-avatar"><ProfilePhoto[^>]+adjustment=\{draft\.profileImageAdjustment\}[^>]+shape="square" softFade=\{draft\.profilePhotoSoftFade\}/);
  assert.match(styles, /\.owner-overview-avatar \{[^}]*width: 64px; height: 64px;[^}]*overflow: hidden/);
  assert.match(styles, /\.public-profile-page:not\(\.owner-management\) \.profile-photo/);
});

test("project crop editor expands below the thumbnail grid rather than inside a grid cell", () => {
  const editor = read("../src/components/editor/portfolio-editor.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(editor, /className="project-crop-editor-row"[\s\S]*<PhotoAdjustmentEditor[\s\S]*onClose=\{\(\) => setAdjustingImageId\(null\)\}/);
  assert.match(editor, /<ImageEditor[^>]+adjusting=\{adjustingImageId === image\.id\}/);
  assert.doesNotMatch(editor, /<details[^>]*>[\s\S]*PhotoAdjustmentEditor/);
  assert.match(editor, /function ImageEditor[\s\S]*<figure className="min-w-0/);
  assert.match(styles, /\.photo-adjustment-editor \{[^}]*width: 100%; min-width: 0/);
  assert.match(styles, /\.project-crop-editor-row \{ min-width: 0/);
});

test("inline editor spacing and Done action stay compact while retaining shared Save Changes state", () => {
  const sections = read("../src/components/editor/sections-editor.tsx");
  const saveBar = read("../src/components/editor/save-bar.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(sections, /section-inline-editor-done/);
  assert.match(styles, /\.section-inline-editor \{ display: grid;[^}]*margin-top: 16px; padding: 16px 4px/);
  assert.match(styles, /\.section-inline-editor-done \{ justify-self: end; min-height: 34px; margin-top: 16px/);
  assert.match(saveBar, /const visible = dirty \|\| saving \|\| disabled \|\| status\?\.tone === "error"/);
  assert.match(styles, /\.owner-editor-scroll-content\.has-fixed-save-bar \{ padding-bottom:/);
});

test("Contact Me shows one concise instruction and preserves its required phone and email fields", () => {
  const dashboard = read("../src/components/owner/owner-dashboard.tsx");
  const editor = read("../src/components/editor/contact-editor.tsx");
  assert.match(dashboard, /const help = id === "contact-me" \? ""/);
  assert.equal((editor.match(/Add your contact details so visitors can reach you\./g) ?? []).length, 1);
  assert.match(editor, /label="Phone number"[^>]+required/);
  assert.match(editor, /label="Email address"[^>]+required/);
});

test("public Skills use full-width rows and section headings have one shared content gap", () => {
  const skills = read("../src/components/profile/skills-expertise.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(skills, /className="profile-expertise-tags"/);
  assert.match(styles, /\.profile-expertise-tags \{ display: grid;[^}]*gap: 8px/);
  assert.match(styles, /\.profile-expertise-tag \{ display: grid; grid-template-columns: minmax\(0, 1fr\) auto/);
  assert.match(styles, /\.public-profile-page \.profile-section-reveal > \.public-profile-panel \{\s*display: grid;\s*row-gap: 12px;[\s\S]*padding: 20px 0/);
});

test("single-photo Gallery preview uses intrinsic proportions and social/payment actions stay visible", () => {
  const content = read("../src/components/profile/profile-section-content.tsx");
  const styles = read("../src/styles/themes.css");
  assert.match(content, /profile-gallery-preview--\$\{photos\.length\}/);
  assert.match(styles, /\.profile-gallery-preview--1 \.profile-gallery-preview-item img \{ width: auto; height: auto; max-width: 100%; max-height: min\(72svh, 560px\); object-fit: contain/);
  assert.match(styles, /\.profile-social-icons \{[^}]*scroll-padding-inline: 12px;[^}]*padding: 2px 12px 4px/);
  assert.match(styles, /\.public-profile-page \.profile-quick-actions--payments \.payment-trigger \{ border-color: var\(--profile-action\);[^}]*color: var\(--profile-action\)/);
});
