import test from "node:test";
import assert from "node:assert/strict";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import type { D1Database } from "@cloudflare/workers-types";
import { createGoogleAuthorization, finishGoogleAuthorization, GoogleOAuthOperationError, listGoogleRecoveryCards } from "@/lib/auth/google-oauth.ts";
import { existsSync, readFileSync } from "node:fs";
import { sanitizeFetchException } from "@/lib/security/fetch-diagnostics.ts";
import { POST as googleLinkPost, GET as googleStartGet } from "../src/app/api/auth/google/start/route.ts";
import { NextRequest } from "next/server";

class FakeStatement {
  values: unknown[] = [];
  private readonly db: FakeDatabase;
  private readonly sql: string;
  constructor(db: FakeDatabase, sql: string) { this.db = db; this.sql = sql; }
  bind(...values: unknown[]) { this.values = values; return this; }
  async run() { this.db.runs.push({ sql: this.sql, values: this.values }); return { meta: { changes: 1 } }; }
  async first<T>() { return this.db.firstValue as T | null; }
  async all<T>() { return { results: this.db.allValues as T[] }; }
}
class FakeDatabase {
  runs: Array<{ sql: string; values: unknown[] }> = [];
  firstValue: unknown = null;
  allValues: unknown[] = [];
  prepare(sql: string) { return new FakeStatement(this, sql); }
}

test("fetch exception diagnostics expose bounded sanitized messages and allowlisted metadata", () => {
  const error = new TypeError("fetch failed for https://private.example/path?secret=value", {
    cause: Object.assign(new Error("getaddrinfo ENOTFOUND private.example"), { name: "Error" }),
  });
  assert.deepEqual(sanitizeFetchException(error), {
    name: "TypeError",
    classification: "connection_failure",
    message: "fetch failed for [url]",
    cause: { name: "Error", classification: "dns_failure", message: "getaddrinfo ENOTFOUND private.example" },
  });

  const longError = new TypeError(`bad request ${"x".repeat(500)}`);
  assert.equal(sanitizeFetchException(longError).message?.length, 240);
});
const asD1 = (db: FakeDatabase) => db as unknown as D1Database;

test("Google authorization uses state, nonce, PKCE, a fixed redirect, and short-lived server transaction", async () => {
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  try {
    const db = new FakeDatabase();
    const url = new URL(await createGoogleAuthorization({ purpose: "recover", returnPath: "/recover" }, asD1(db)));
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("redirect_uri"), "https://cards.example/api/auth/google/callback");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.ok(url.searchParams.get("code_challenge"));
    assert.ok(url.searchParams.get("state"));
    assert.ok(url.searchParams.get("nonce"));
    assert.match(db.runs[0].sql, /expires_at/);
    assert.equal(db.runs[0].values[3], "recover");
    assert.equal(db.runs[0].values[6], "/recover");
    assert.ok(String(db.runs[0].values[0]) !== url.searchParams.get("state"));
  } finally {
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("authorization callback exchanges a mocked code and validates Google signature and OIDC claims", async () => {
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  try {
    const nonce = "nonce-for-test";
    const tx = { nonce_value: nonce, code_verifier: "verifier", purpose: "recover", card_id: null, owner_session_id: null, return_path: "/recover" };
    const db = new FakeDatabase(); db.firstValue = tx;
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = await exportJWK(publicKey); Object.assign(jwk, { kid: "test-key", alg: "RS256", use: "sig" });
    const idToken = await new SignJWT({ nonce, email: "owner@example.com", email_verified: true })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" }).setIssuer("https://accounts.google.com")
      .setAudience(process.env.GOOGLE_CLIENT_ID).setSubject("google-stable-subject").setIssuedAt().setExpirationTime("5m").sign(privateKey);
    let tokenRequest: Request | undefined;
    const fetcher: typeof fetch = async (input, init) => {
      const request = input instanceof Request ? input : new Request(input, init);
      if (request.url === "https://oauth2.googleapis.com/token") { tokenRequest = request; return Response.json({ id_token: idToken }); }
      if (request.url === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({ keys: [jwk] });
      throw new Error("Unexpected mocked URL");
    };
    const result = await finishGoogleAuthorization({ state: "state-from-browser", code: "mock-authorization-code", fetcher }, asD1(db));
    assert.equal(result.purpose, "recover");
    assert.equal(result.sub, "google-stable-subject");
    assert.deepEqual(result.cards, []);
    assert.ok(tokenRequest);
    const params = new URLSearchParams(await tokenRequest.text());
    assert.equal(params.get("code"), "mock-authorization-code");
    assert.equal(params.get("code_verifier"), "verifier");
    assert.equal(params.get("client_secret"), "test-secret");
    assert.doesNotMatch(JSON.stringify(result), /test-secret|owner@example\.com/);
  } finally {
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("token exchange constructs a form POST and invokes the runtime global fetch as a method", async () => {
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  const originalFetch = globalThis.fetch;
  try {
    const db = new FakeDatabase();
    db.firstValue = { nonce_value: "nonce", code_verifier: "stored-verifier", purpose: "link", card_id: "card", owner_session_id: "session", return_path: "/my-card?section=privacy-security" };
    let tokenFailure: GoogleOAuthOperationError | undefined;
    let tokenParams: URLSearchParams | undefined;
    const runtimeGlobal = globalThis as typeof globalThis & { fetch: typeof fetch };
    runtimeGlobal.fetch = function (this: typeof globalThis, input: RequestInfo | URL, init?: RequestInit) {
      if (this !== runtimeGlobal) throw new TypeError("Illegal invocation");
      if (String(input) === "https://oauth2.googleapis.com/token") {
        assert.equal(init?.method, "POST");
        assert.equal(new Headers(init?.headers).get("content-type"), "application/x-www-form-urlencoded");
        assert.equal(init?.cache, undefined);
        assert.equal(init?.redirect, "manual");
        tokenParams = new URLSearchParams(String(init?.body));
        return Promise.resolve(Response.json({ error: "invalid_grant" }, { status: 400 }));
      }
      throw new Error("Unexpected mocked URL");
    } as typeof fetch;

    await assert.rejects(finishGoogleAuthorization({ state: "state", code: "authorization-code" }, asD1(db)), (error: unknown) => {
      assert.ok(error instanceof GoogleOAuthOperationError);
      assert.equal(error.stage, "token_exchange");
      assert.equal(error.classification, "http_error");
      tokenFailure = error;
      return true;
    });
    assert.ok(tokenFailure);
    assert.equal(tokenParams?.get("code"), "authorization-code");
    assert.equal(tokenParams?.get("client_id"), "test-client.apps.googleusercontent.com");
    assert.equal(tokenParams?.get("client_secret"), "test-secret");
    assert.equal(tokenParams?.get("redirect_uri"), "https://cards.example/api/auth/google/callback");
    assert.equal(tokenParams?.get("grant_type"), "authorization_code");
    assert.equal(tokenParams?.get("code_verifier"), "stored-verifier");
  } finally {
    globalThis.fetch = originalFetch;
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("token redirects are rejected before their response body is read", async () => {
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  try {
    const db = new FakeDatabase();
    db.firstValue = { nonce_value: "nonce", code_verifier: "verifier", purpose: "recover", card_id: null, owner_session_id: null, return_path: "/recover" };
    let read = false;
    await assert.rejects(finishGoogleAuthorization({ state: "state", code: "code", fetcher: async (_input, init) => {
      assert.equal(init?.redirect, "manual");
      return { status: 302, ok: false, json: async () => { read = true; throw new Error("body must not be read"); } } as unknown as Response;
    } }, asD1(db)), (error: unknown) => {
      assert.ok(error instanceof GoogleOAuthOperationError);
      assert.equal(error.stage, "token_exchange");
      assert.equal(error.classification, "redirect_rejected");
      assert.equal(error.httpStatus, 302);
      return true;
    });
    assert.equal(read, false);
  } finally {
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("JWKS fetch forces manual redirects and rejects 3xx responses", async () => {
  const { verifyGoogleIdToken } = await import("@/lib/auth/google-oauth.ts");
  const nonce = "nonce";
  let read = false;
  const { privateKey } = await generateKeyPair("RS256");
  const token = await new SignJWT({ nonce, email: "owner@example.com", email_verified: true }).setProtectedHeader({ alg: "RS256", kid: "redirect-key" }).setIssuer("https://accounts.google.com").setAudience("client").setSubject("subject").setIssuedAt().setExpirationTime("5m").sign(privateKey);
  await assert.rejects(verifyGoogleIdToken(token, "nonce", "client", async (_input, init) => {
    assert.equal(init?.redirect, "manual");
    return { status: 307, ok: false, json: async () => { read = true; throw new Error("body must not be read"); } } as unknown as Response;
  }), /redirect/);
  assert.equal(read, false);
});

test("token fetch TypeError is classified as a network failure", async () => {
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  try {
    const db = new FakeDatabase();
    db.firstValue = { nonce_value: "nonce", code_verifier: "verifier", purpose: "recover", card_id: null, owner_session_id: null, return_path: "/recover" };
    await assert.rejects(finishGoogleAuthorization({ state: "state", code: "code", fetcher: async () => { throw new TypeError("network is unavailable"); } }, asD1(db)), (error: unknown) => {
      assert.ok(error instanceof GoogleOAuthOperationError);
      assert.equal(error.stage, "token_exchange");
      assert.equal(error.classification, "network_failure");
      return true;
    });
  } finally {
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("OAuth callback is bound to the initiating browser with a short-lived HttpOnly state cookie", () => {
  const start = readFileSync(new URL("../src/app/api/auth/google/start/route.ts", import.meta.url), "utf8");
  const callback = readFileSync(new URL("../src/app/api/auth/google/callback/route.ts", import.meta.url), "utf8");
  assert.match(start, /tapbayan_google_oauth_state/);
  assert.match(start, /httpOnly: true/);
  assert.match(start, /sameSite: "lax"/);
  assert.match(start, /maxAge: 600/);
  assert.match(callback, /state !== cookieState/);
  assert.match(callback, /maxAge: 0/);
});

test("callback failures preserve the OAuth purpose and Google recovery mode", () => {
  const callback = readFileSync(new URL("../src/app/api/auth/google/callback/route.ts", import.meta.url), "utf8");
  const recovery = readFileSync(new URL("../src/components/owner/recovery-form.tsx", import.meta.url), "utf8");
  assert.match(callback, /purpose === "link" \? "\/my-card\?section=privacy-security" : "\/recover"/);
  assert.match(callback, /target\.searchParams\.set\("method", "google"\)/);
  assert.match(callback, /console\.warn\("google_oauth_callback"/);
  assert.match(recovery, /googleFailure === "failed"/);
  assert.match(recovery, /Google recovery could not be completed/);
  assert.match(recovery, /googleFailure === "failed"[\s\S]*Google recovery could not be completed/);
});

test("Google config diagnostics expose only presence and redirect URI shape", async () => {
  const googleOAuth = await import("@/lib/auth/google-oauth.ts");
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "never-log-this-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  try {
    const status = googleOAuth.googleOAuthConfigurationStatus();
    assert.deepEqual(status, { clientIdPresent: true, clientSecretPresent: true, redirectUri: "https://cards.example/api/auth/google/callback" });
    assert.doesNotMatch(JSON.stringify(status), /never-log-this-secret|test-client/);
  } finally {
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("token endpoint errors expose status and allowlisted OAuth code without response details", async () => {
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "never-log-this-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  try {
    const db = new FakeDatabase();
    db.firstValue = { nonce_value: "nonce", code_verifier: "verifier", purpose: "link", card_id: "card", owner_session_id: "session", return_path: "/my-card?section=privacy-security" };
    await assert.rejects(finishGoogleAuthorization({ state: "state", code: "code", fetcher: async () => Response.json({ error: "invalid_grant", error_description: "sensitive provider detail" }, { status: 400 }) }, asD1(db)), (error: unknown) => {
      assert.ok(error instanceof GoogleOAuthOperationError);
      assert.equal(error.stage, "token_exchange");
      assert.equal(error.classification, "http_error");
      assert.equal(error.httpStatus, 400);
      assert.equal(error.oauthError, "invalid_grant");
      assert.equal(error.purpose, "link");
      assert.doesNotMatch(JSON.stringify(error), /never-log-this-secret|sensitive provider detail|invalid_grant.*description/);
      return true;
    });
    db.firstValue = { nonce_value: "nonce", code_verifier: "verifier", purpose: "recover", card_id: null, owner_session_id: null, return_path: "/recover" };
    await assert.rejects(finishGoogleAuthorization({ state: "state", code: "code", fetcher: async () => Response.json({ error: "secret-attacker-value" }, { status: 401 }) }, asD1(db)), (error: unknown) => {
      assert.ok(error instanceof GoogleOAuthOperationError);
      assert.equal(error.oauthError, undefined);
      assert.equal(error.purpose, "recover");
      return true;
    });
  } finally {
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("verified Google email is stored only for the unchanged linked subject and exposed through owner authorization", () => {
  const oauth = readFileSync(new URL("../src/lib/auth/google-oauth.ts", import.meta.url), "utf8");
  const ownerRoute = readFileSync(new URL("../src/app/api/owner/google-account/route.ts", import.meta.url), "utf8");
  const publicSerializer = readFileSync(new URL("../src/lib/db/public-profile.ts", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  const activation = readFileSync(new URL("../src/components/owner/activation-form.tsx", import.meta.url), "utf8");
  assert.match(oauth, /payload\.email_verified !== true/);
  assert.match(oauth, /verified_email/);
  assert.match(oauth, /WHERE google_owner_accounts\.google_sub = excluded\.google_sub/);
  assert.match(oauth, /UPDATE google_owner_accounts SET verified_email = \?1 WHERE google_sub = \?2/);
  assert.match(ownerRoute, /requireOwnerRequest\(request\)/);
  assert.match(ownerRoute, /SELECT linked_at, verified_email FROM google_owner_accounts WHERE card_id = \?1 AND email_verified = 1/);
  assert.match(ownerRoute, /email: account\?\.verified_email/);
  assert.doesNotMatch(publicSerializer, /google_owner_accounts|verified_email/);
  assert.match(dashboard, /Update email/);
  assert.match(dashboard, /googleEmail/);
  assert.match(dashboard, /GoogleLinkButton/);
  assert.match(activation, /GoogleLinkButton/);
  assert.doesNotMatch([dashboard, activation].join("\n"), /href="\/api\/auth\/google\/start\?purpose=link"/);
});

test("Google account linking requires an authenticated same-origin POST and legacy GET cannot create a transaction", async () => {
  const prior = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT_URI };
  process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-secret";
  process.env.GOOGLE_REDIRECT_URI = "https://cards.example/api/auth/google/callback";
  const db = new FakeDatabase();
  db.firstValue = { session_id: "owner-session", card_id: "card-1", expires_at: "2099-01-01T00:00:00.000Z" };
  const contextKey = Symbol.for("__cloudflare-context__");
  const priorContext = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: asD1(db) } };
  try {
    const missingOrigin = await googleLinkPost(new NextRequest("https://cards.example/api/auth/google/start?purpose=link", { method: "POST", headers: { cookie: "tapbayan_owner_session=owner-token" } }));
    assert.equal(missingOrigin.status, 403);
    const crossOrigin = await googleLinkPost(new NextRequest("https://cards.example/api/auth/google/start?purpose=link", { method: "POST", headers: { origin: "https://attacker.example", cookie: "tapbayan_owner_session=owner-token" } }));
    assert.equal(crossOrigin.status, 403);
    const invalidFetchMetadata = await googleLinkPost(new NextRequest("https://cards.example/api/auth/google/start?purpose=link", { method: "POST", headers: { origin: "https://cards.example", "sec-fetch-site": "cross-site", cookie: "tapbayan_owner_session=owner-token" } }));
    assert.equal(invalidFetchMetadata.status, 403);
    assert.equal(db.runs.length, 0);

    const legacyGet = await googleStartGet(new NextRequest("https://cards.example/api/auth/google/start?purpose=link", { headers: { cookie: "tapbayan_owner_session=owner-token", "sec-fetch-site": "same-origin" } }));
    assert.equal(legacyGet.status, 405);
    assert.equal(legacyGet.headers.get("allow"), "POST");
    assert.equal(db.runs.length, 0);

    const unauthenticated = await googleLinkPost(new NextRequest("https://cards.example/api/auth/google/start?purpose=link", { method: "POST", headers: { origin: "https://cards.example" } }));
    assert.equal(unauthenticated.status, 401);
    assert.equal(db.runs.length, 0);

    const authorized = await googleLinkPost(new NextRequest("https://cards.example/api/auth/google/start?purpose=link", { method: "POST", headers: { origin: "https://cards.example", cookie: "tapbayan_owner_session=owner-token" } }));
    assert.equal(authorized.status, 200);
    const response = await authorized.json() as { success: boolean; authorizationUrl: string };
    const authorization = new URL(response.authorizationUrl);
    assert.equal(response.success, true);
    assert.equal(authorization.origin, "https://accounts.google.com");
    assert.ok(authorization.searchParams.get("state"));
    assert.ok(authorization.searchParams.get("nonce"));
    assert.ok(authorization.searchParams.get("code_challenge"));
    assert.match(authorized.headers.get("set-cookie") ?? "", /tapbayan_google_oauth_state/);
    assert.match(db.runs[0]!.sql, /INSERT INTO google_oauth_transactions/);
    assert.equal(db.runs[0]!.values[3], "link");
  } finally {
    if (priorContext === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = priorContext;
    if (prior.id === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = prior.id;
    if (prior.secret === undefined) delete process.env.GOOGLE_CLIENT_SECRET; else process.env.GOOGLE_CLIENT_SECRET = prior.secret;
    if (prior.redirect === undefined) delete process.env.GOOGLE_REDIRECT_URI; else process.env.GOOGLE_REDIRECT_URI = prior.redirect;
  }
});

test("Google recovery still returns every active card linked to one account and OAuth transactions are one-time", async () => {
  const db = new FakeDatabase();
  db.firstValue = { google_sub: "google-subject" };
  db.allValues = [{ card_id: "card-one", public_slug: "one" }, { card_id: "card-two", public_slug: "two" }];
  assert.deepEqual(await listGoogleRecoveryCards("recovery-grant", asD1(db)), [
    { card_id: "card-one", public_slug: "one" },
    { card_id: "card-two", public_slug: "two" },
  ]);
  const oauth = readFileSync(new URL("../src/lib/auth/google-oauth.ts", import.meta.url), "utf8");
  assert.match(oauth, /DELETE FROM google_recovery_grants WHERE token_hash = \?1 AND expires_at/);
  assert.match(oauth, /FROM google_owner_accounts g JOIN nfc_cards c ON c.id = g.card_id/);
  assert.match(oauth, /DELETE FROM google_oauth_transactions WHERE state_hash = \?1 AND expires_at[\s\S]*RETURNING nonce_value/);
});

test("temporary production token-fetch endpoint and obsolete references are removed", () => {
  assert.equal(existsSync(new URL("../src/app/api/admin/diagnostics/google-token-fetch/route.ts", import.meta.url)), false);
  const documentation = readFileSync(new URL("./WORKER-OAUTH-FETCH-DIAGNOSTIC.md", import.meta.url), "utf8");
  assert.doesNotMatch(documentation, /api\/admin\/diagnostics\/google-token-fetch/);
});
