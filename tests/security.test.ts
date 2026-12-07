import test from "node:test";
import assert from "node:assert/strict";
import { MissingD1BindingError, requireDatabase } from "../src/lib/db/client.ts";
import { socialLinksInputSchema } from "../src/lib/validation/social.ts";
import { isSameOriginRequest, safeAdminRedirect } from "../src/lib/auth/csrf.ts";

test("database access fails explicitly when the D1 binding is absent", () => {
  assert.throws(() => requireDatabase(), MissingD1BindingError);
});

test("social validation rejects duplicate platform entries at the application boundary", () => {
  const result = socialLinksInputSchema.safeParse([
    { platform: "instagram", url: "https://instagram.com/example", enabled: true },
    { platform: "instagram", url: "https://instagram.com/other", enabled: true },
  ]);
  assert.equal(result.success, false);
});

test("admin mutation requests without a same-origin header are rejected before D1 access", () => {
  assert.equal(isSameOriginRequest(new Request("https://tapbayan.example/api/admin/cards", { method: "POST" })), false);
});

test("admin post-login redirects remain same-origin after URL normalization", () => {
  assert.equal(safeAdminRedirect("/admin/cards?page=2"), "/admin/cards?page=2");
  assert.equal(safeAdminRedirect("//attacker.example"), "/admin");
  assert.equal(safeAdminRedirect("/\\attacker.example"), "/admin");
  assert.equal(safeAdminRedirect("https://attacker.example"), "/admin");
});
