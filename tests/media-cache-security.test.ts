import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("owner-only hidden media is returned with private no-store cache controls", () => {
  const route = readFileSync(new URL("../src/app/api/media/[...key]/route.ts", import.meta.url), "utf8");
  assert.match(route, /let privateOwnerAccess = false/);
  // Business logo, portfolio and the Christmas photo (while Christmas mode is off).
  assert.equal((route.match(/privateOwnerAccess = true/g) ?? []).length, 3);
  assert.match(route, /privateOwnerAccess \? \{ \.\.\.MEDIA_HEADERS, "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", Vary: "Cookie" \} : MEDIA_HEADERS/);
  assert.match(route, /requireOwnerRequest\(_request, profile\.cardId\)/);
});

test("profile and cover object deletion follows the D1 reference update", () => {
  const route = readFileSync(new URL("../src/app/api/upload/route.ts", import.meta.url), "utf8");
  const deleteBranch = route.slice(route.indexOf('if (parsed.kind === "profile" || parsed.kind === "cover")'));
  assert.ok(deleteBranch.indexOf("updateProfileImage(") < deleteBranch.indexOf("deleteMediaObject(storageKey)"));
  assert.ok(deleteBranch.indexOf("updateProfileCoverImage(") < deleteBranch.indexOf("deleteMediaObject(storageKey)"));
});
