import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { applySecurityHeaders, buildContentSecurityPolicy, getSecurityHeaders } from "@/lib/security/headers";

const EXPECTED_HEADERS = ["Content-Security-Policy", "Strict-Transport-Security", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy"];

function assertSecurityHeaders(response: Response, label: string) {
  for (const { key, value } of getSecurityHeaders()) {
    assert.equal(response.headers.get(key), value, `${label} should send ${key}`);
  }
}

test("security header set covers framing, sniffing, HTTPS, referrer and CSP", () => {
  assert.deepEqual(getSecurityHeaders().map(({ key }) => key), EXPECTED_HEADERS);
  const csp = buildContentSecurityPolicy();
  for (const directive of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "connect-src 'self'"]) {
    assert.ok(csp.includes(directive), `CSP should include ${directive}`);
  }
  // The owner editor's HEIC fallback runs heic2any in a blob: worker that uses new Function.
  assert.match(csp, /worker-src 'self' blob:/);
  assert.match(csp, /script-src 'self' 'unsafe-inline' 'unsafe-eval'/);
  // R2 media and gallery images are same-origin; Google and other profile photos are https.
  assert.match(csp, /img-src 'self' https: blob: data:/);
  assert.doesNotMatch(csp, /\*|http:/);
});

test("applySecurityHeaders adds missing headers and keeps route headers, status and body", async () => {
  const route = new Response("hello", { status: 404, headers: { "Cache-Control": "no-store, max-age=0", "Referrer-Policy": "no-referrer", "Content-Type": "text/plain" } });
  const secured = applySecurityHeaders(route);
  assert.equal(secured.status, 404);
  assert.equal(await secured.text(), "hello");
  assert.equal(secured.headers.get("Cache-Control"), "no-store, max-age=0");
  assert.equal(secured.headers.get("Content-Type"), "text/plain");
  assert.equal(secured.headers.get("Referrer-Policy"), "no-referrer", "a stricter route policy must win");
  assert.equal(secured.headers.get("X-Frame-Options"), "DENY");
  assert.equal(secured.headers.get("Content-Security-Policy"), buildContentSecurityPolicy());

  // Redirects (Google sign-in, owner links) have immutable headers in some runtimes.
  const redirect = applySecurityHeaders(Response.redirect("https://accounts.google.com/o/oauth2/v2/auth", 302));
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("Location"), "https://accounts.google.com/o/oauth2/v2/auth");
  assertSecurityHeaders(redirect, "redirect");

  // Owner sign-in responses set more than one cookie; wrapping must keep each one.
  const cookies = new Headers();
  cookies.append("Set-Cookie", "tapbayan_owner=one; Path=/; HttpOnly");
  cookies.append("Set-Cookie", "tapbayan_google_oauth_state=; Path=/api/auth/google; Max-Age=0");
  const signedIn = applySecurityHeaders(new Response(null, { status: 303, headers: cookies }));
  assert.deepEqual(signedIn.headers.getSetCookie(), ["tapbayan_owner=one; Path=/; HttpOnly", "tapbayan_google_oauth_state=; Path=/api/auth/google; Max-Age=0"]);
});

test("worker entrypoint applies the security headers to every OpenNext response", () => {
  const worker = readFileSync(new URL("../worker.mjs", import.meta.url), "utf8");
  assert.match(worker, /import \{ applySecurityHeaders \} from "\.\/src\/lib\/security\/headers\.ts"/);
  assert.match(worker, /return applySecurityHeaders\(await openNextWorker\.fetch\(request, env, ctx\)\)/);
});

test("public/_headers gives static assets the same security headers", () => {
  const file = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
  const rules = file.split("\n").filter((line) => line.trim() && !line.startsWith("#"));
  assert.equal(rules[0], "/*");
  const nextRule = rules.findIndex((line, index) => index > 0 && line.startsWith("/"));
  const parsed = rules.slice(1, nextRule === -1 ? undefined : nextRule).map((line) => {
    const at = line.indexOf(":");
    return { key: line.slice(0, at).trim(), value: line.slice(at + 1).trim() };
  });
  assert.deepEqual(parsed, getSecurityHeaders());
});

test("public/_headers lets browsers keep hashed Next build files for a year", () => {
  const file = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
  const rules = file.split("\n").filter((line) => line.trim() && !line.startsWith("#"));
  const at = rules.indexOf("/_next/static/*");
  assert.ok(at > 0, "the /_next/static/* rule must follow the site-wide rule");
  assert.deepEqual(rules.slice(at + 1), ["  Cache-Control: public, max-age=31536000, immutable"]);
  assert.equal(rules.filter((line) => line.startsWith("/")).length, 2, "no other path rules, so public files keep revalidating");
});

// The end-to-end check against the real OpenNext worker lives in
// tests/open-next-scheduled-workerd.test.ts, which shares one workerd boot.
