import test from "node:test";
import assert from "node:assert/strict";
import { pbkdf2Sync } from "node:crypto";
import { readFileSync } from "node:fs";
import { verifyLegacyPassword } from "../src/lib/auth/legacy-passwords.ts";
import { hashPassword, verifyPassword } from "../src/lib/auth/passwords.ts";
import { clearAdminSessionCookie, setAdminSessionCookie, ADMIN_SESSION_TTL_SECONDS } from "../src/lib/auth/session-cookie.ts";
import { isSameOriginRequest, safeAdminRedirect } from "../src/lib/auth/csrf.ts";

test("PBKDF2 password hashes verify correctly and never equal the password", async () => {
  const hash = await hashPassword("correct horse battery staple", { iterations: 100_000 });
  assert.match(hash, /^pbkdf2-sha256\$100000\$/);
  assert.notEqual(hash, "correct horse battery staple");
  assert.equal(await verifyPassword("correct horse battery staple", hash), true);
  assert.equal(await verifyPassword("wrong password", hash), false);
});

test("legacy PBKDF2 hashes are migrated offline without entering the Worker request path", async () => {
  const password = "known test password";
  const salt = Buffer.from("00112233445566778899aabbccddeeff", "hex");
  const digest = pbkdf2Sync(password, salt, 210_000, 32, "sha256");
  const hash = `pbkdf2-sha256$210000$${salt.toString("base64url")}$${digest.toString("base64url")}`;
  assert.equal(verifyLegacyPassword(password, hash), true);
  assert.equal(verifyLegacyPassword(`${password}!`, hash), false);
  assert.equal(await verifyPassword(password, hash), false);

  const migratedHash = await hashPassword(password);
  assert.match(migratedHash, /^pbkdf2-sha256\$100000\$/);
  assert.equal(await verifyPassword(password, migratedHash), true);
  assert.equal(await verifyPassword(`${password}!`, migratedHash), false);
});

test("session cookies are HttpOnly, SameSite=Lax, and secure over HTTPS", () => {
  const response = new Response();
  setAdminSessionCookie(response, "opaque-token", "https://tapbayan.example/admin");
  const cookie = response.headers.get("set-cookie") ?? "";
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Max-Age=/);
  const cleared = new Response();
  clearAdminSessionCookie(cleared, "http://localhost:3000/admin");
  assert.match(cleared.headers.get("set-cookie") ?? "", /Max-Age=0/);
});

test("origin and redirect guards reject CSRF and open redirects", () => {
  assert.equal(isSameOriginRequest(new Request("https://tapbayan.example/api/admin/logout", { method: "POST", headers: { origin: "https://evil.example" } })), false);
  assert.equal(isSameOriginRequest(new Request("https://tapbayan.example/api/admin/logout", { method: "POST", headers: { origin: "https://tapbayan.example" } })), true);
  assert.equal(safeAdminRedirect("//evil.example"), "/admin");
  assert.equal(safeAdminRedirect("https://evil.example"), "/admin");
  assert.equal(safeAdminRedirect("/admin/cards"), "/admin/cards");
});

test("sessions reject expired records and throttling is D1-backed", () => {
  const adminSql = readFileSync(new URL("../src/lib/db/admin.ts", import.meta.url), "utf8");
  const rateSql = readFileSync(new URL("../src/lib/db/admin-rate-limit.ts", import.meta.url), "utf8");
  assert.match(adminSql, /expires_at > strftime/);
  assert.match(rateSql, /admin_login_attempts/);
  assert.ok(ADMIN_SESSION_TTL_SECONDS > 0);
});

test("admin identifier lookup keeps email login compatible with pre-username schemas", () => {
  const adminSql = readFileSync(new URL("../src/lib/db/admin.ts", import.meta.url), "utf8");
  assert.match(adminSql, /email = \?1 COLLATE NOCASE/);
  assert.match(adminSql, /no column named username/);
});
