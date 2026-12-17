import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EDITOR_SECTIONS, getEditorStatus, getNextEditorSection, getOwnerPublicCardPath, resolveEditorDestination } from "../src/components/owner/owner-types.ts";
import { isSupportedImageType, isWithinImageLimit, COVER_IMAGE_MAX_BYTES, PORTFOLIO_IMAGE_MAX_BYTES } from "../src/components/editor/media-validation.ts";
import { getGalleryUploadBlockers, hasGalleryUploadsInProgress } from "../src/lib/gallery-upload-state.ts";

test("owner editor navigation exposes every supported section and wraps predictably", () => {
  assert.deepEqual(EDITOR_SECTIONS.map((section) => section.id), ["profile", "appearance", "content", "christmas", "socials-contact", "privacy-security", "nfc-card", "help-support"]);
  assert.deepEqual(EDITOR_SECTIONS.map((section) => section.label), ["Profile", "Appearance", "Content", "Christmas Mode", "Contact & Socials", "Account & Privacy", "Your Card", "Help"]);
  assert.equal(getNextEditorSection("profile", -1), "help-support");
  assert.equal(getNextEditorSection("help-support", 1), "profile");
  assert.equal(getNextEditorSection("content", 1), "christmas");
});

test("Manage destinations resolve to focused editor sections and stay selected on direct navigation", () => {
  const manage = readFileSync(new URL("../src/components/profile/public-card-header.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/app/(owner)/my-card/page.tsx", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.deepEqual(resolveEditorDestination("portfolio"), { category: "content", contentId: "projects" });
  assert.deepEqual(resolveEditorDestination("photos"), { category: "profile" });
  assert.deepEqual(resolveEditorDestination("sections"), { category: "content" });
  assert.deepEqual(resolveEditorDestination("unknown"), {});
  assert.match(manage, /manageHref\(section\.id\)/);
  assert.match(page, /searchParams: Promise<\{ section\?: string \| string\[\] \}>/);
  assert.match(page, /resolveEditorDestination\(rawSection\)/);
  assert.match(page, /initialSection=\{initialDestination\.category\}/);
  assert.match(dashboard, /useState<EditorSectionId>\(selectedSection\)/);
  assert.match(dashboard, /Back to Manage/);
  assert.match(dashboard, /<EditorSection section=\{activeSection\} props=\{editorSectionProps\}/);
  assert.match(dashboard, /<SaveBar/);
  assert.match(dashboard, /workspaceMode === "manage"/);
});

test("Manage Editor Public View links to the authenticated owner's card slug", () => {
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/app/(owner)/my-card/page.tsx", import.meta.url), "utf8");
  assert.equal(getOwnerPublicCardPath("owner-card-123"), "/card/owner-card-123");
  assert.equal(getOwnerPublicCardPath("owner card"), "/card/owner%20card");
  assert.notEqual(getOwnerPublicCardPath("owner-card-123"), "/");
  assert.match(dashboard, /getOwnerPublicCardPath\(profile\.slug\)/);
  assert.match(page, /getCardById\(session\.cardId\)/);
  assert.match(page, /slug: card\.publicSlug/);
});

test("editor status keeps save success, warning, and failure semantically distinct", () => {
  assert.deepEqual(getEditorStatus("success", "Profile saved."), { tone: "success", message: "Profile saved." });
  assert.equal(getEditorStatus("warning", "Review the highlighted fields.").tone, "warning");
  assert.equal(getEditorStatus("error", "Unable to save profile.").tone, "error");
});

test("editor media validation matches the supported upload API types and limits", () => {
  assert.equal(isSupportedImageType("image/jpeg"), true);
  assert.equal(isSupportedImageType("image/gif"), false);
  assert.equal(isWithinImageLimit(PORTFOLIO_IMAGE_MAX_BYTES, PORTFOLIO_IMAGE_MAX_BYTES), true);
  assert.equal(isWithinImageLimit(PORTFOLIO_IMAGE_MAX_BYTES + 1, PORTFOLIO_IMAGE_MAX_BYTES), false);
  assert.equal(isWithinImageLimit(COVER_IMAGE_MAX_BYTES, COVER_IMAGE_MAX_BYTES), true);
});

test("owner dashboard protects dirty edits and reports staged media failure without implying publication", () => {
  const source = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.match(source, /beforeunload/);
  assert.match(source, /JSON\.stringify\(draft\) !== JSON\.stringify\(savedDraft\)/);
  assert.match(source, /Published profile and portfolio changes were not committed/);
  assert.match(source, /stagedPortfolioKeys\.map/);
  assert.match(source, /AppearanceEditor/);
  assert.match(source, /pendingCoverFile/);
  assert.match(source, /uploadMedia\(pendingCoverFile, "cover"/);
  assert.match(source, /appearanceMode: draft\.appearanceMode/);
  assert.match(source, /Share/);
  assert.doesNotMatch(source, /OwnerIdentityCard/);
  assert.match(source, /EDITOR_SECTIONS\.find\(\(item\) => item\.id === activeSection\)\?\.label/);
  assert.doesNotMatch(source, /<h2 id="privacy-heading"[^>]*>Privacy &amp; Security<\/h2>/);
  assert.doesNotMatch(source, /secret|token/i);
});

test("Gallery failed jobs block saves until retried or explicitly removed, and Save Changes remains single-flight", () => {
  const pending = [{ fileName: "portrait.jpg", state: "pending" as const }];
  const failed = [{ fileName: "portrait.jpg", state: "failed" as const }];
  const uploaded = [{ fileName: "landscape.png", state: "uploaded" as const }];
  assert.equal(hasGalleryUploadsInProgress(pending), true);
  assert.equal(hasGalleryUploadsInProgress([{ fileName: "portrait.jpg", state: "uploading" }]), true);
  assert.deepEqual(getGalleryUploadBlockers([...failed, ...uploaded]), ["portrait.jpg"]);
  assert.deepEqual(getGalleryUploadBlockers(uploaded), [], "removing the failed job permits save without touching successful uploads");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  const editor = readFileSync(new URL("../src/components/editor/gallery-editor.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /if \(galleryFailedUploads\.length\)[\s\S]*?Retry or remove failed Gallery photos before saving/);
  assert.match(dashboard, /if \(saveLock\.current \|\| saving\) return/);
  assert.match(dashboard, /saveLock\.current = true/);
  assert.match(editor, /onClick=\{\(\) => void retry\(job\)\}/);
  assert.match(editor, /onClick=\{\(\) => removeFailedJob\(job\)\}/);
  assert.match(editor, /state: "uploaded", percent: 100/);
  assert.doesNotMatch(editor, /setJobs\(\(current\) => current\.filter\(\(item\).*upload\(/);
});

test("activation completes with safe public-card actions and protected media upload kinds", () => {
  const source = readFileSync(new URL("../src/components/owner/activation-form.tsx", import.meta.url), "utf8");
  assert.match(source, /Your card is ready to share/);
  assert.match(source, /Edit My Profile/);
  assert.match(source, /Share My Card/);
  assert.match(source, /fetch\("\/api\/upload"/);
  assert.doesNotMatch(source, /kind: "cover"|CoverImageUpload/);
  assert.match(source, /\/card\/\$\{encodeURIComponent\(slug\)\}/);
  assert.match(source, /Activate my card/);
  assert.doesNotMatch(source, /Activation progress/);
  assert.match(source, /target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(source, /secret.*publicPath|publicPath.*secret/);
});

test("Manage has no profile preview and saves to the actual current public slug", () => {
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(dashboard, /LiveCardPreview|Live preview|Preview unsaved changes|workspaceMode === "preview"/);
  assert.match(dashboard, /router\.replace\(`\$\{getOwnerPublicCardPath\(profile\.slug\)\}\?saved=1`\)/);
  assert.ok(dashboard.includes("const [showSavedNotice, setShowSavedNotice] = useState(false)"));
});
