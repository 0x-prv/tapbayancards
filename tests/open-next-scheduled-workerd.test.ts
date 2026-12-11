import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { after, before, test } from "node:test";
import { getSecurityHeaders } from "@/lib/security/headers";
import { startWrangler } from "./workerd/start-wrangler.ts";

// One OpenNext worker serves every test in this file: booting the full app under
// workerd is the slowest step, and a second copy starves the other workerd tests.
let origin = "";
let stop = () => {};

before(async () => {
  ({ origin, stop } = await startWrangler({
    config: "tests/workerd/open-next-scheduled.wrangler.jsonc", databaseName: "tapbayan-open-next-scheduled-test",
    persistDir: ".wrangler/state/open-next-scheduled-test-v3", port: 8798, inspectorPort: 9238, testScheduled: true,
    // Only the real Tapbayan home page counts, so another worker on this port cannot pass for it.
    isReady: async (url) => { const response = await fetch(`${url}/`); return response.status === 200 && (await response.text()).includes("one tap away"); },
  }));
}, { timeout: 180_000 });

after(() => stop());

function assertSecurityHeaders(response: Response, label: string) {
  for (const { key, value } of getSecurityHeaders()) {
    assert.equal(response.headers.get(key), value, `${label} should send ${key}`);
  }
}

test("OpenNext wrapper handles scheduled cleanup with local D1 and R2 bindings", { timeout: 60_000 }, async () => {
  assert.ok(origin, "the generated OpenNext fetch entrypoint should start under workerd");
  const scheduled = await fetch(`${origin}/cdn-cgi/local/scheduled?format=json`);
  assert.equal(scheduled.status, 200, `scheduled cleanup should run through the OpenNext wrapper: ${await scheduled.text()}`);
});

test("deployed OpenNext worker sends security headers on pages, APIs, redirects, errors and static files", { timeout: 60_000 }, async () => {
  assert.ok(origin, "the generated OpenNext fetch entrypoint should start under workerd");

  const home = await fetch(`${origin}/`);
  assert.equal(home.status, 200);
  assertSecurityHeaders(home, "home page");

  const privacy = await fetch(`${origin}/privacy`);
  assert.equal(privacy.status, 200);
  assertSecurityHeaders(privacy, "privacy page");

  const missingPage = await fetch(`${origin}/no-such-page-for-header-test`);
  assert.equal(missingPage.status, 404);
  assertSecurityHeaders(missingPage, "404 page");

  const api = await fetch(`${origin}/api/profiles/no-such-profile`);
  assert.equal(api.status, 404);
  assert.match(api.headers.get("Cache-Control") ?? "", /no-store/, "route cache headers must survive");
  assertSecurityHeaders(api, "profile API");

  // Without Google credentials the sign-in start redirects back to /recover.
  const googleStart = await fetch(`${origin}/api/auth/google/start?purpose=recover`, { redirect: "manual" });
  assert.equal(googleStart.status, 307);
  assert.match(googleStart.headers.get("Location") ?? "", /\/recover\?google=unavailable$/);
  assertSecurityHeaders(googleStart, "Google sign-in redirect");

  // Files below are served from .open-next/assets by Cloudflare, not the worker:
  // they get their headers from public/_headers, copied in by the OpenNext build.
  const publicFile = await fetch(`${origin}/manifest.webmanifest`);
  assert.equal(publicFile.status, 200);
  assertSecurityHeaders(publicFile, "public file (rerun npx opennextjs-cloudflare build if this is missing)");
  assert.doesNotMatch(publicFile.headers.get("Cache-Control") ?? "", /immutable/, "public files can change under the same name");

  const staticDir = new URL("../.open-next/assets/_next/static/chunks/", import.meta.url);
  const chunk = readdirSync(staticDir).find((name) => name.endsWith(".js"));
  assert.ok(chunk, "the OpenNext build should contain a JS chunk");
  const script = await fetch(`${origin}/_next/static/chunks/${chunk}`);
  assert.equal(script.status, 200);
  assertSecurityHeaders(script, "Next static chunk");
  assert.equal(script.headers.get("Cache-Control"), "public, max-age=31536000, immutable", "hashed build files are cached for a year");

  const headersFile = await fetch(`${origin}/_headers`);
  assert.doesNotMatch(await headersFile.text(), /Content-Security-Policy:/, "the _headers rules file must not be served");
});
