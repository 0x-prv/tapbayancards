import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(new URL("../src/styles/themes.css", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
const saveBar = readFileSync(new URL("../src/components/editor/save-bar.tsx", import.meta.url), "utf8");

function themeTokens(selector: string): Record<string, string> {
  const block = css.match(new RegExp(`${selector}\\s*\\{([^}]+)\\}`))?.[1];
  assert.ok(block, `Missing theme token block for ${selector}`);
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-fA-F]{6});/g)].map((match) => [match[1], match[2]]));
}

function luminance(hex: string): number {
  const channels = hex.slice(1).match(/.{2}/g)!.map((channel) => parseInt(channel, 16) / 255).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("Manage and its body portal share one explicit light or dark token scope", () => {
  assert.match(dashboard, /className=\{`manage-theme owner-management[\s\S]*data-manage-theme=\{draft\.appearanceMode/);
  assert.match(saveBar, /className="manage-theme owner-save-bar-mobile" data-manage-theme=\{appearance\}/);
  assert.match(css, /\.manage-theme\[data-manage-theme="dark"\]/);
  assert.doesNotMatch(css, /\.owner-management\.public-profile-page--dark\s*\{/);
  assert.doesNotMatch(css, /\.theme-card \[class\*="text-"\]/);
});

test("Manage light and dark text, statuses, controls, focus, and actions meet contrast targets", () => {
  for (const [label, tokens] of [
    ["light", themeTokens("\\.manage-theme")],
    ["dark", themeTokens("\\.manage-theme\\[data-manage-theme=\"dark\"\\]")],
  ] as const) {
    for (const background of [tokens["manage-page"], tokens["manage-surface"], tokens["manage-control"]]) {
      for (const foreground of [tokens["manage-text"], tokens["manage-copy"], tokens["manage-muted"]]) {
        assert.ok(contrast(foreground, background) >= 4.5, `${label}: ${foreground} on ${background} is below 4.5:1`);
      }
    }
    assert.ok(contrast(tokens["manage-danger"], tokens["manage-danger-surface"]) >= 4.5, `${label}: error text is below 4.5:1`);
    assert.ok(contrast(tokens["manage-success"], tokens["manage-success-surface"]) >= 4.5, `${label}: success text is below 4.5:1`);
    assert.ok(contrast(tokens["manage-warning"], tokens["manage-warning-surface"]) >= 4.5, `${label}: warning text is below 4.5:1`);
    assert.ok(contrast(tokens["manage-action-text"], tokens["manage-action"]) >= 4.5, `${label}: action text is below 4.5:1`);
    assert.ok(contrast("#ffffff", tokens["manage-brand-fill"]) >= 4.5, `${label}: filled brand control text is below 4.5:1`);
    assert.ok(contrast(tokens["manage-focus"], tokens["manage-surface"]) >= 3, `${label}: focus indicator is below 3:1`);
    for (const background of [tokens["manage-control"], tokens["manage-surface"]]) {
      assert.ok(contrast(tokens["manage-border-strong"], background) >= 3, `${label}: control border is below 3:1`);
    }
  }
});

test("Manage logo, overview, Appearance headings, and fixed save bar use the shared theme", () => {
  const appearance = readFileSync(new URL("../src/components/editor/appearance-editor.tsx", import.meta.url), "utf8");
  const cover = readFileSync(new URL("../src/components/editor/cover-image-upload.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /TapbayanLogo className="h-11 w-11" appearance=\{draft\.appearanceMode/);
  assert.match(dashboard, /manage-topbar border-b border-border/);
  assert.match(css, /\.tapbayan-logo\[data-logo-appearance="dark"\] \.tapbayan-logo-light,[\s\S]*?display: none !important/);
  assert.match(css, /\.tapbayan-logo\[data-logo-appearance="dark"\] \.tapbayan-logo-dark,[\s\S]*?display: block !important/);
  assert.match(css, /\.tapbayan-logo\[data-logo-appearance="light"\] \.tapbayan-logo-light \{ display: block !important/);
  assert.match(css, /\.tapbayan-logo\[data-logo-appearance="light"\] \.tapbayan-logo-dark \{ display: none !important/);
  assert.doesNotMatch(dashboard, /className="eyebrow[^\"]*">Manage your (profile|card)/i);
  assert.match(appearance, />Cover style<\/h2>/);
  assert.match(cover, />Your cover photo<\/h3>/);
  assert.doesNotMatch(appearance, />Cover<\/h2>/);
  assert.doesNotMatch(css, /backdrop-filter:\s*blur\(10px\)/);
  assert.match(css, /\.owner-save-bar-mobile \.owner-save-bar[^}]*background:\s*var\(--profile-surface\)/);
  assert.match(css, /\.owner-save-bar-mobile\s*\{ position: fixed[^}]*env\(safe-area-inset-bottom/);
});
