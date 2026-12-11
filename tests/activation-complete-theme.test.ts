import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const form = readFileSync(new URL("../src/components/owner/activation-form.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const complete = form.slice(form.indexOf("function ActivationComplete("), form.indexOf("function ReviewGroup("));

test("activation success screen uses the same shared surfaces as the activation steps", () => {
  assert.ok(complete.length > 0, "ActivationComplete should exist");
  assert.match(complete, /className="surface-card p-5 sm:p-8"/);
  assert.match(complete, /className="surface-inset mt-6 flex items-start gap-3 p-4"/);
  assert.match(complete, /text-left/);
  // Classes that no stylesheet defines, and the one-off mint panel, must not come back.
  assert.doesNotMatch(complete, /profile-card-surface|rounded-tap-md|bg-brand-soft|border-brand\/\d+/);
  for (const className of ["surface-card", "surface-inset", "btn-primary", "btn-secondary", "btn-outline", "btn-quiet"]) {
    assert.match(css, new RegExp(`\\.${className}\\s*\\{`), `${className} must be defined in globals.css`);
  }
});

test("activation success screen keeps one gold action and Tapbayan's primary/outline action pair", () => {
  assert.equal(complete.match(/btn-secondary/g)?.length, 1, "only Continue with Google should be gold");
  assert.match(complete, /GoogleLinkButton label="Continue with Google" className="btn btn-secondary/);
  assert.match(complete, /className="btn btn-primary min-h-12">\s*<ArrowRight[^>]*\/> View My Card/);
  assert.match(complete, /className="btn btn-outline min-h-12">\s*<PenLine[^>]*\/> Edit My Profile/);
  assert.match(complete, /className="btn btn-outline min-h-12">\s*<Share2[^>]*\/> Share My Card/);
  assert.match(complete, /bg-success-surface text-success/);
});
