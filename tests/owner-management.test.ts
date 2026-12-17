import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EDITOR_SECTIONS, resolveEditorDestination } from "../src/components/owner/owner-types.ts";
import { PROFILE_SECTION_REGISTRY } from "../src/types/profile-sections.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("owner management has the unified menu order and redirects legacy Sections navigation", () => {
  assert.deepEqual(EDITOR_SECTIONS.map(({ id }) => id), ["profile", "appearance", "content", "christmas", "socials-contact", "privacy-security", "nfc-card", "help-support"]);
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  assert.match(dashboard, /section\.id === "help-support" \? <Link href="\/my-card\/leads"[\s\S]*?<\/Link> : null\}[\s\S]*?<button key=\{section\.id\}/);
  assert.match(dashboard, /Edit, organize and show your sections/);
  assert.deepEqual(resolveEditorDestination("sections"), { category: "content" });
  assert.deepEqual(resolveEditorDestination("resume"), { category: "content", contentId: "resume-cv" });
  assert.deepEqual(resolveEditorDestination("account"), { category: "privacy-security" });
  assert.deepEqual(resolveEditorDestination("appearance"), { category: "appearance" });
});

test("content management opens the selected editor directly and supports built-in and custom sections", () => {
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  const sectionsEditor = source("../src/components/editor/sections-editor.tsx");
  const expected = PROFILE_SECTION_REGISTRY.map(({ id }) => id);
  assert.ok(expected.includes("about-me"));
  assert.match(sectionsEditor, /section\.type === "custom" && section\.id === selectedContentId/);
  assert.match(sectionsEditor, /renderInlineEditor\?\.\(section\)/);
  // The list is grouped by the turned-on profile types; the rest is folded under "Other sections".
  assert.match(sectionsEditor, /groupSectionsByProfileType\(ordered/);
  assert.match(sectionsEditor, /Other sections · \$\{groups\.other\.length\}/);
  assert.match(sectionsEditor, /Hide other sections/);
  assert.match(sectionsEditor, /section-config-icon/);
  assert.match(sectionsEditor, /section-reorder-controls[\s\S]*?section-config-icon[\s\S]*?section-config-copy[\s\S]*?section-visibility-toggle[\s\S]*?section-edit-button/);
  assert.match(sectionsEditor, /moveSectionWithinGroup\(all, visible, id, direction\)/);
  assert.match(sectionsEditor, /className="section-drag-handle"[\s\S]*?onPointerDown=\{\(event\) => startDrag\(event, section\.id\)\}[\s\S]*?<GripVertical/);
  assert.match(sectionsEditor, /onKeyDown=\{\(event\) => handleKeyboardMove\(event, section\.id\)\}/);
  assert.doesNotMatch(sectionsEditor, /aria-label=\{`Move \$\{section\.title\} (up|down)`\}/);
  assert.match(sectionsEditor, /updateSection\(section\.id, \{ enabled: event\.target\.checked \}\)/);
  assert.match(sectionsEditor, /Visible to visitors/);
  assert.match(sectionsEditor, /No content yet/);
  assert.match(sectionsEditor, /<Plus aria-hidden="true" size=\{15\} \/> Add Custom Section/);
  assert.doesNotMatch(sectionsEditor, /Restore default title and icon|Reset names and order/);
  assert.match(sectionsEditor, /section-content-group-heading/);
  for (const id of expected) {
    assert.ok(dashboard.includes(`case "${id}"`) || dashboard.includes(`selectedContentId === "${id}"`), `missing focused editor ${id}`);
  }
  assert.match(dashboard, /<ContentSection id=\{section\.id\}/);
  assert.match(sectionsEditor, /scrollIntoView\(\{ behavior: window\.matchMedia/);
  assert.match(dashboard, /visibleCount=\{publicSections\.length\}/);
  assert.match(dashboard, /case "contact-me": return .*<ContactEditor draft=\{draft\}/);
  assert.doesNotMatch(dashboard, /ContactContentReference/);
  assert.match(sectionsEditor, /setEditingSectionId\(isEditing \? null : section\.id\)/);
  assert.match(dashboard, /const \[draft, setDraft\] = useState<ProfileDraft>/);
  assert.match(dashboard, /const \[newPortfolioProject, setNewPortfolioProject\] = useState<NewPortfolioProjectDraft>/);
  assert.match(dashboard, /newPortfolioProjectFiles\.length > 0/);
  assert.match(dashboard, /Finish creating this project before saving your changes/);
});

test("draft, staged media, one save lock, and conflict version remain owned by the dashboard across views", () => {
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  assert.match(dashboard, /const \[draft, setDraft\] = useState<ProfileDraft>/);
  assert.match(dashboard, /const saveLock = useRef\(false\)/);
  assert.match(dashboard, /expectedUpdatedAt: profileVersion\.current/);
  assert.match(dashboard, /pendingPortfolioFiles/);
  assert.doesNotMatch(dashboard, /setWorkspaceMode\("preview"\)|LiveCardPreview|Live preview|Preview unsaved changes/);
  assert.match(dashboard, /sessionStorage\.setItem\("tapbayan-profile-saved", "1"\)/);
  assert.match(dashboard, /router\.replace\(`\$\{getOwnerPublicCardPath\(profile\.slug\)\}\?saved=1`\)/);
  assert.match(dashboard, /if \(saveLock\.current \|\| saving\) return/);
  assert.match(dashboard, /SavingOverlay/);
  assert.match(dashboard, /Published profile and portfolio changes were not committed/);
  assert.match(dashboard, /setWorkspaceMode\("manage"\)/);
  assert.match(dashboard, /setSavedDraft\(nextDraft\)/);
});

test("owner overview uses server-loaded card status and only exposes the public slug", () => {
  const page = source("../src/app/(owner)/my-card/page.tsx");
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  assert.match(page, /getOwnerPageSession\(\)/);
  assert.match(page, /cardStatus=\{card\.status\}/);
  assert.match(dashboard, /Card · \{cardStatus/);
  assert.match(dashboard, /getOwnerPublicCardPath\(profile\.slug\)/);
  assert.match(dashboard, /onClick=\{\(event\) => \{ if \(saving\) event\.preventDefault\(\); \}\}/);
  assert.doesNotMatch(dashboard, /onClick=.*handleSave|onClick=.*validateDraft/);
  assert.doesNotMatch(dashboard, /activationSecret|sessionToken|recoveryToken/);
});

test("Manage topbar contains only the Tapbayan brand and preserves owner navigation", () => {
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  const header = dashboard.match(/<header className="manage-topbar border-b border-border pt-\[var\(--safe-top\)\]">([\s\S]*?)<\/header>/)?.[1] ?? "";
  assert.match(header, /Tapbayan Cards/);
  assert.doesNotMatch(header, /<button|<Eye|LogOut|Public profile/);
  assert.match(dashboard, /pt-\[var\(--safe-top\)\]/);
  assert.match(dashboard, /setWorkspaceMode\("manage"\)/);
});

test("security actions remain independent of profile save redirect", () => {
  const dashboard = source("../src/components/owner/owner-dashboard.tsx");
  const disconnect = dashboard.slice(dashboard.indexOf("async function disconnect()"), dashboard.indexOf("function NfcCardPanel"));
  assert.doesNotMatch(disconnect, /router\.replace|tapbayan-profile-saved/);
  assert.match(dashboard, /router\.replace\(`\$\{getOwnerPublicCardPath\(profile\.slug\)\}\?saved=1`\)/);
});
