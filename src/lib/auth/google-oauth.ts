import { createRemoteJWKSet, jwtVerify } from "jose";
import type { SanitizedFetchException } from "../security/fetch-diagnostics.ts";
import type { D1Database } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireDatabase } from "../db/client.ts";
import { hashToken } from "./token-hash.ts";
import { getOwnerSessionFromToken, createOwnerSession } from "./owner-session.ts";

export const GOOGLE_STATE_TTL_SECONDS = 10 * 60;
export const GOOGLE_BROWSER_COOKIE = "tapbayan_google_browser";
const GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export type GooglePurpose = "link" | "recover";
export type GoogleOAuthEnv = { GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; GOOGLE_REDIRECT_URI?: string; NEXT_PUBLIC_SITE_URL?: string };
type OAuthState = { purpose: GooglePurpose; card_id: string | null; owner_session_id: string | null; nonce: string; pkce_verifier: string; browser_binding_hash: string; expires_at: string };

export class GoogleOAuthError extends Error {
  readonly stage: string;
  readonly code: string;
  constructor(stage: string, code: string) { super(code); this.stage = stage; this.code = code; this.name = "GoogleOAuthError"; }
}

function oauthEnv(): GoogleOAuthEnv {
  try { return getCloudflareContext({ async: false }).env as GoogleOAuthEnv; }
  catch { return process.env as GoogleOAuthEnv; }
}

export function logGoogleOAuthFailure(stage: string, code: string): void {
  console.error(JSON.stringify({ event: "google_oauth_failure", stage, code }));
}

function requiredConfig(env = oauthEnv()) {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = env.GOOGLE_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) throw new GoogleOAuthError("configuration", "missing_google_oauth_binding");
  let parsed: URL;
  try { parsed = new URL(redirectUri); } catch { throw new GoogleOAuthError("configuration", "invalid_redirect_uri"); }
  if (parsed.protocol !== "https:" && process.env.NODE_ENV === "production") throw new GoogleOAuthError("configuration", "insecure_redirect_uri");
  if (parsed.pathname !== "/api/auth/google/callback" || parsed.search || parsed.hash) throw new GoogleOAuthError("configuration", "invalid_redirect_uri");
  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!siteUrl && process.env.NODE_ENV === "production") throw new GoogleOAuthError("configuration", "site_origin_missing");
  if (siteUrl) {
    try { if (new URL(siteUrl).origin !== parsed.origin) throw new GoogleOAuthError("configuration", "redirect_uri_origin_mismatch"); }
    catch (error) { if (error instanceof GoogleOAuthError) throw error; throw new GoogleOAuthError("configuration", "invalid_site_origin"); }
  }
  return { clientId, clientSecret, redirectUri };
}

function randomValue(size = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(size)); let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function challenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  let binary = ""; for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function browserCookieAttributes(requestUrl: string, maxAge: number): string {
  const secure = new URL(requestUrl).protocol === "https:" || process.env.NODE_ENV === "production";
  return `Path=/api/auth/google; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export async function startGoogleOAuth(input: { purpose: GooglePurpose; ownerToken?: string; database?: D1Database; env?: GoogleOAuthEnv }) {
  const config = requiredConfig(input.env);
  let ownerSession: Awaited<ReturnType<typeof getOwnerSessionFromToken>> = null;
  if (input.purpose === "link") {
    try { ownerSession = await getOwnerSessionFromToken(input.ownerToken, input.database); }
    catch { throw new GoogleOAuthError("database", "owner_session_lookup_failed"); }
    if (!ownerSession) throw new GoogleOAuthError("owner_session", "invalid_owner_session");
  }
  const state = `${input.purpose}.${randomValue()}`;
  const nonce = randomValue(); const verifier = randomValue(48); const browserBinding = randomValue();
  const expiresAt = new Date(Date.now() + GOOGLE_STATE_TTL_SECONDS * 1000).toISOString();
  try {
    await requireDatabase(input.database).prepare("INSERT INTO google_oauth_states (state_hash, purpose, card_id, owner_session_id, nonce, pkce_verifier, browser_binding_hash, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)")
      .bind(await hashToken(state), input.purpose, ownerSession?.cardId ?? null, ownerSession?.sessionId ?? null, nonce, verifier, await hashToken(browserBinding), expiresAt).run();
  } catch { throw new GoogleOAuthError("database", "oauth_state_persist_failed"); }
  const url = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
  url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, response_type: "code", scope: "openid email", state, nonce, code_challenge: await challenge(verifier), code_challenge_method: "S256", prompt: "select_account" }).toString();
  return { authorizationUrl: url.toString(), browserBinding };
}

export async function consumeOAuthState(state: string, browserBinding: string | undefined, database?: D1Database): Promise<OAuthState> {
  const db = requireDatabase(database); const stateHash = await hashToken(state);
  let row: OAuthState | null;
  try {
    row = await db.prepare("DELETE FROM google_oauth_states WHERE state_hash = ?1 AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') RETURNING purpose, card_id, owner_session_id, nonce, pkce_verifier, browser_binding_hash, expires_at").bind(stateHash).first<OAuthState>();
    if (!row) {
      await db.prepare("DELETE FROM google_oauth_states WHERE state_hash = ?1").bind(stateHash).run();
      throw new GoogleOAuthError("state", "missing_expired_or_replayed_state");
    }
  } catch (error) { if (error instanceof GoogleOAuthError) throw error; throw new GoogleOAuthError("database", "oauth_state_consume_failed"); }
  if (!browserBinding || await hashToken(browserBinding) !== row.browser_binding_hash) throw new GoogleOAuthError("browser_binding", "browser_binding_mismatch");
  return row;
}

export async function exchangeAndVerifyGoogleCode(input: { code: string; verifier: string; nonce: string; env?: GoogleOAuthEnv }): Promise<{ subject: string; email: string }> {
  const config = requiredConfig(input.env);
  let response: Response;
  try {
    response = await fetch(GOOGLE_TOKEN_ENDPOINT, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: input.code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.redirectUri, grant_type: "authorization_code", code_verifier: input.verifier }), cache: "no-store" });
  } catch { throw new GoogleOAuthError("token_exchange", "token_endpoint_unavailable"); }
  if (!response.ok) throw new GoogleOAuthError("token_exchange", "token_exchange_rejected");
  const tokens = await response.json().catch(() => null) as { id_token?: unknown } | null;
  if (!tokens || typeof tokens.id_token !== "string") throw new GoogleOAuthError("token_exchange", "id_token_missing");
  let claims;
  try { ({ payload: claims } = await jwtVerify(tokens.id_token, GOOGLE_JWKS, { issuer: ["https://accounts.google.com", "accounts.google.com"], audience: config.clientId, requiredClaims: ["sub", "email", "email_verified", "nonce", "exp"] })); }
  catch { throw new GoogleOAuthError("token_verification", "id_token_invalid"); }
  if (claims.nonce !== input.nonce) throw new GoogleOAuthError("token_verification", "nonce_mismatch");
  if (claims.email_verified !== true || typeof claims.email !== "string" || !claims.email || typeof claims.sub !== "string" || !claims.sub) throw new GoogleOAuthError("token_verification", "email_not_verified_or_identity_incomplete");
  return { subject: claims.sub, email: claims.email };
}

export async function linkGoogleAccount(input: { cardId: string; subject: string; email: string; database?: D1Database }): Promise<void> {
  const db = requireDatabase(input.database);
  try {
    const subjectOwner = await db.prepare("SELECT card_id FROM owner_google_accounts WHERE google_sub = ?1").bind(input.subject).first<{ card_id: string }>();
    if (subjectOwner && subjectOwner.card_id !== input.cardId) throw new GoogleOAuthError("account_linking", "google_account_already_linked");
    const row = await db.prepare("SELECT google_sub FROM owner_google_accounts WHERE card_id = ?1").bind(input.cardId).first<{ google_sub: string }>();
    if (row && row.google_sub !== input.subject) throw new GoogleOAuthError("account_linking", "card_already_linked");
    if (row) {
      await db.prepare("UPDATE owner_google_accounts SET email = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?2 AND google_sub = ?3").bind(input.email, input.cardId, input.subject).run();
    } else {
      await db.prepare("INSERT INTO owner_google_accounts (card_id, google_sub, email) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM nfc_cards c JOIN owner_credentials oc ON oc.card_id = c.id WHERE c.id = ?1 AND c.status = 'active' AND oc.claimed_at IS NOT NULL)").bind(input.cardId, input.subject, input.email).run();
      const verify = await db.prepare("SELECT card_id FROM owner_google_accounts WHERE card_id = ?1 AND google_sub = ?2").bind(input.cardId, input.subject).first();
      if (!verify) throw new GoogleOAuthError("account_linking", "card_ownership_not_valid");
    }
  } catch (error) { if (error instanceof GoogleOAuthError) throw error; throw new GoogleOAuthError("database", "google_account_write_failed"); }
}

export async function recoverGoogleOwner(subject: string, database?: D1Database) {
  const db = requireDatabase(database);
  try {
    const row = await db.prepare("SELECT a.card_id FROM owner_google_accounts a JOIN nfc_cards c ON c.id = a.card_id JOIN owner_credentials oc ON oc.card_id = c.id WHERE a.google_sub = ?1 AND c.status = 'active' AND oc.claimed_at IS NOT NULL").bind(subject).first<{ card_id: string }>();
    if (!row) throw new GoogleOAuthError("account_linking", "google_account_not_linked");
    return await createOwnerSession(row.card_id, db);
  } catch (error) { if (error instanceof GoogleOAuthError) throw error; throw new GoogleOAuthError("database", "google_account_lookup_failed"); }
}

export async function getLinkedGoogleAccount(cardId: string, database?: D1Database): Promise<{ linked: boolean }> {
  try { const row = await requireDatabase(database).prepare("SELECT 1 AS linked FROM google_owner_accounts WHERE card_id = ?1 AND email_verified = 1").bind(cardId).first(); return { linked: Boolean(row) }; }
  catch { throw new GoogleOAuthError("database", "google_account_lookup_failed"); }
}

export async function getOAuthStateForCallback(state: string, browserBinding: string | undefined, database?: D1Database) {
  return consumeOAuthState(state, browserBinding, database);
}

export function parseOAuthPurpose(state: string | null): GooglePurpose | null {
  const prefix = state?.split(".", 1)[0]; return prefix === "link" || prefix === "recover" ? prefix : null;
}

export function getOAuthFailureTarget(purpose: GooglePurpose | null): string {
  return purpose === "link" ? "/my-card?google=link_failed" : "/recover?google=recovery_failed";
}

export function assertLinkOwnerSession(session: { sessionId: string; cardId: string } | null, state: { card_id: string | null; owner_session_id: string | null }): asserts session is { sessionId: string; cardId: string } {
  if (!session || session.cardId !== state.card_id || session.sessionId !== state.owner_session_id) throw new GoogleOAuthError("owner_session", "owner_session_changed_or_expired");
}

export function getGoogleConfig(env?: GoogleOAuthEnv) { return requiredConfig(env); }

// ---------------------------------------------------------------------------
// Transaction-backed authorization flow.
//
// State, nonce and the PKCE verifier live in `google_oauth_transactions` for
// ten minutes and are consumed exactly once, so a replayed callback cannot
// complete. Errors carry only an allowlisted stage/classification pair: the
// provider's response body may name the client secret or the owner's email.
// ---------------------------------------------------------------------------

import { customFetch } from "jose";
import { sanitizeFetchException } from "../security/fetch-diagnostics.ts";
import { prepareOwnerSession } from "./owner-session.ts";

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const oauthEncoder = new TextEncoder();

const randomUrlToken = (bytes = 32): string => {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...value)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};

const sha256UrlDigest = async (value: string): Promise<string> =>
  btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", oauthEncoder.encode(value)))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

export function googleClientId(): string {
  return process.env.GOOGLE_CLIENT_ID?.trim() || "";
}

export function googleClientSecret(): string {
  return process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
}

export function googleRedirectUri(): string {
  const redirect = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (!redirect) throw new Error("Google redirect URI is not configured.");
  const url = new URL(redirect);
  if (url.protocol !== "https:" || url.pathname !== "/api/auth/google/callback" || url.search || url.hash) {
    throw new Error("Google redirect URI configuration is invalid.");
  }
  return url.toString();
}

/** Exposes only presence flags and the redirect URI shape — never the values. */
export function googleOAuthConfigurationStatus(): { clientIdPresent: boolean; clientSecretPresent: boolean; redirectUri: string } {
  const clientId = googleClientId();
  const clientSecret = googleClientSecret();
  let redirectUri = "invalid";
  try {
    redirectUri = new URL(googleRedirectUri()).origin + new URL(googleRedirectUri()).pathname;
  } catch {
    // An unparseable configuration stays reported as "invalid".
  }
  return { clientIdPresent: Boolean(clientId), clientSecretPresent: Boolean(clientSecret), redirectUri };
}

export type GoogleOAuthStage =
  | "configuration"
  | "state_hash"
  | "state_consume"
  | "token_exchange"
  | "token_response"
  | "id_token_validation"
  | "owner_link"
  | "recovery_lookup";

export type GoogleOAuthErrorDetails = {
  httpStatus?: number;
  oauthError?: string;
  purpose?: GooglePurpose;
  exception?: SanitizedFetchException;
};

export class GoogleOAuthOperationError extends Error {
  readonly stage: GoogleOAuthStage;
  readonly classification: string;
  readonly httpStatus?: number;
  readonly oauthError?: string;
  readonly purpose?: GooglePurpose;
  readonly exception?: SanitizedFetchException;

  constructor(stage: GoogleOAuthStage, classification: string, details: GoogleOAuthErrorDetails = {}) {
    super(classification);
    this.name = "GoogleOAuthOperationError";
    this.stage = stage;
    this.classification = classification;
    this.httpStatus = details.httpStatus;
    this.oauthError = details.oauthError;
    this.purpose = details.purpose;
    this.exception = details.exception;
  }
}

const SAFE_OAUTH_ERRORS = new Set([
  "invalid_request",
  "invalid_client",
  "invalid_grant",
  "unauthorized_client",
  "unsupported_grant_type",
  "invalid_scope",
  "access_denied",
  "server_error",
  "temporarily_unavailable",
]);

function allowlistedOAuthError(value: unknown): string | undefined {
  return typeof value === "string" && SAFE_OAUTH_ERRORS.has(value) ? value : undefined;
}

function errorClass(error: unknown): string {
  if (error instanceof TypeError) return "network_or_runtime_type_error";
  if (error instanceof Error) return "operation_error";
  return "unknown_error";
}

export type GoogleFetcher = (input: any, init?: any) => Promise<Response>;

export async function verifyGoogleIdToken(
  idToken: string,
  nonce: string,
  clientId: string,
  fetcher: GoogleFetcher = (input, init) => globalThis.fetch(input, init),
): Promise<{ sub: string; email: string }> {
  const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), {
    [customFetch]: async (input: any, init?: any) => {
      // A redirected JWKS response could point at an attacker-controlled key set.
      const response = await fetcher(input, { ...init, redirect: "manual" });
      if (response.status >= 300 && response.status < 400) throw new Error("Google JWKS endpoint returned a redirect.");
      return response;
    },
  } as any);
  const { payload } = await jwtVerify(idToken, jwks, { issuer: GOOGLE_ISSUERS, audience: clientId, clockTolerance: 5 });
  if (
    typeof payload.sub !== "string" ||
    !payload.sub ||
    payload.nonce !== nonce ||
    payload.email_verified !== true ||
    typeof payload.email !== "string" ||
    (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== clientId) ||
    (typeof payload.azp === "string" && payload.azp !== clientId)
  ) throw new Error("Google account verification failed.");
  return { sub: payload.sub, email: payload.email.trim().toLowerCase() };
}

export async function createGoogleAuthorization(
  input: { purpose: GooglePurpose; returnPath: string; cardId?: string | null; ownerSessionId?: string | null },
  database?: any,
): Promise<string> {
  const clientId = googleClientId();
  if (!clientId || !googleClientSecret()) throw new Error("Google sign-in is not configured.");
  const state = randomUrlToken();
  const nonce = randomUrlToken();
  const verifier = randomUrlToken(48);
  const challenge = await sha256UrlDigest(verifier);
  if (input.purpose === "link" && (!input.cardId || !input.ownerSessionId)) throw new Error("Owner authentication required.");
  await requireDatabase(database)
    .prepare("INSERT INTO google_oauth_transactions (state_hash, nonce_value, code_verifier, purpose, card_id, owner_session_id, return_path, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)")
    .bind(await hashToken(state), nonce, verifier, input.purpose, input.cardId ?? null, input.ownerSessionId ?? null, input.returnPath, new Date(Date.now() + 10 * 60000).toISOString())
    .run();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: googleRedirectUri(), response_type: "code", scope: "openid email", state, nonce, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account", }).toString();
  return url.toString();
}

export type GoogleAuthorizationResult = {
  purpose: GooglePurpose;
  returnPath: string;
  linked: boolean;
  sub: string;
  cards?: Array<{ card_id: string; public_slug: string | null }>;
};

export async function finishGoogleAuthorization(
  input: { state: string; code: string; fetcher?: GoogleFetcher },
  database?: any,
): Promise<GoogleAuthorizationResult> {
  if (!googleClientId() || !googleClientSecret()) throw new GoogleOAuthOperationError("configuration", "configuration_missing");
  let db;
  try {
    db = requireDatabase(database);
  } catch (error) {
    throw new GoogleOAuthOperationError("state_consume", error instanceof Error && error.name === "MissingD1BindingError" ? "database_binding_missing" : errorClass(error));
  }
  let stateHash: string;
  try {
    stateHash = await hashToken(input.state);
  } catch (error) {
    throw new GoogleOAuthOperationError("state_hash", errorClass(error));
  }
  let tx: any;
  try {
    tx = await db
      .prepare("DELETE FROM google_oauth_transactions WHERE state_hash = ?1 AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') RETURNING nonce_value, code_verifier, purpose, card_id, owner_session_id, return_path")
      .bind(stateHash)
      .first();
  } catch (error) {
    throw new GoogleOAuthOperationError("state_consume", errorClass(error));
  }
  if (!tx || (tx.purpose === "link" && !tx.card_id)) throw new GoogleOAuthOperationError("state_consume", "transaction_missing_or_expired");

  const operationError = (stage: GoogleOAuthStage, classification: string, details: GoogleOAuthErrorDetails = {}) =>
    new GoogleOAuthOperationError(stage, classification, { ...details, purpose: tx.purpose });

  const fetcher = input.fetcher;
  let tokenResponse: Response;
  let tokenBody: URLSearchParams;
  try {
    tokenBody = new URLSearchParams({ code: input.code, client_id: googleClientId(), client_secret: googleClientSecret(), redirect_uri: googleRedirectUri(), grant_type: "authorization_code", code_verifier: tx.code_verifier, });
  } catch (error) {
    throw operationError("token_exchange", errorClass(error));
  }
  let serializedTokenBody: string;
  try {
    serializedTokenBody = tokenBody.toString();
  } catch {
    throw operationError("token_exchange", "invalid_request_construction");
  }
  const tokenRequestOptions = { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: serializedTokenBody, redirect: "manual" as const, };
  try {
    // globalThis.fetch is called as a method so the runtime's receiver check passes.
    tokenResponse = input.fetcher
      ? await input.fetcher("https://oauth2.googleapis.com/token", tokenRequestOptions)
      : await globalThis.fetch("https://oauth2.googleapis.com/token", tokenRequestOptions);
  } catch (error) {
    throw operationError("token_exchange", "network_failure", { exception: sanitizeFetchException(error) });
  }
  // Reject a redirect before reading the body: the target is not Google.
  if (tokenResponse.status >= 300 && tokenResponse.status < 400) throw operationError("token_exchange", "redirect_rejected", { httpStatus: tokenResponse.status });
  let tokenResult: any;
  try {
    tokenResult = await tokenResponse.json();
  } catch (error) {
    throw operationError("token_response", errorClass(error), { httpStatus: tokenResponse.status });
  }
  if (!tokenResponse.ok) throw operationError("token_exchange", "http_error", { httpStatus: tokenResponse.status, oauthError: allowlistedOAuthError(tokenResult.error) });
  if (!tokenResult.id_token) throw operationError("token_response", "id_token_missing", { httpStatus: tokenResponse.status });

  let sub: string;
  let email: string;
  try {
    ({ sub, email } = await verifyGoogleIdToken(tokenResult.id_token, tx.nonce_value, googleClientId(), fetcher));
  } catch (error) {
    throw operationError("id_token_validation", error instanceof TypeError ? "jwks_fetch_or_runtime_error" : "verification_failed");
  }

  if (tx.purpose === "link") {
    let result: any;
    try {
      result = await db
        .prepare("INSERT INTO google_owner_accounts (card_id, google_sub, email_verified, verified_email) SELECT ?1, ?2, 1, ?4 WHERE EXISTS (SELECT 1 FROM owner_sessions s JOIN nfc_cards c ON c.id = s.card_id JOIN owner_credentials oc ON oc.card_id = s.card_id WHERE s.id = ?3 AND s.card_id = ?1 AND s.revoked_at IS NULL AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND c.status = 'active' AND oc.claimed_at IS NOT NULL) ON CONFLICT(card_id) DO UPDATE SET verified_email = excluded.verified_email, linked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE google_owner_accounts.google_sub = excluded.google_sub")
        .bind(tx.card_id, sub, tx.owner_session_id, email)
        .run();
    } catch (error) {
      throw operationError("owner_link", errorClass(error));
    }
    if (!result.meta.changes) throw operationError("owner_link", "owner_session_invalid_or_google_subject_mismatch");
    return { purpose: tx.purpose, returnPath: tx.return_path, linked: true, sub };
  }

  let accounts: any;
  try {
    await db.prepare("UPDATE google_owner_accounts SET verified_email = ?1 WHERE google_sub = ?2 AND email_verified = 1").bind(email, sub).run();
    accounts = await db
      .prepare("SELECT c.id AS card_id, c.public_slug FROM google_owner_accounts g JOIN nfc_cards c ON c.id = g.card_id JOIN owner_credentials oc ON oc.card_id = c.id WHERE g.google_sub = ?1 AND g.email_verified = 1 AND c.status = 'active' AND oc.claimed_at IS NOT NULL ORDER BY g.linked_at ASC")
      .bind(sub)
      .all();
  } catch (error) {
    throw operationError("recovery_lookup", errorClass(error));
  }
  return { purpose: tx.purpose, returnPath: tx.return_path, linked: false, sub, cards: accounts.results ?? [] };
}

export async function createGoogleRecoveryGrant(sub: string, database?: any): Promise<string> {
  const token = randomUrlToken();
  await requireDatabase(database)
    .prepare("INSERT INTO google_recovery_grants (token_hash, google_sub, expires_at) VALUES (?1, ?2, ?3)")
    .bind(await hashToken(token), sub, new Date(Date.now() + 5 * 60000).toISOString())
    .run();
  return token;
}

export type GoogleRecoveryCard = { card_id: string; public_slug: string | null };

export async function listGoogleRecoveryCards(token: string, database?: any): Promise<GoogleRecoveryCard[] | null> {
  const db = requireDatabase(database);
  const sub = await db
    .prepare("SELECT google_sub FROM google_recovery_grants WHERE token_hash = ?1 AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')")
    .bind(await hashToken(token))
    .first<{ google_sub: string }>();
  if (!sub) return null;
  const rows = await db
    .prepare("SELECT c.id AS card_id, c.public_slug FROM google_owner_accounts g JOIN nfc_cards c ON c.id = g.card_id JOIN owner_credentials oc ON oc.card_id = c.id WHERE g.google_sub = ?1 AND g.email_verified = 1 AND c.status = 'active' AND oc.claimed_at IS NOT NULL ORDER BY g.linked_at ASC")
    .bind(sub.google_sub)
    .all<GoogleRecoveryCard>();
  return rows.results ?? [];
}

/** Consumes the one-time grant, then issues an owner session for one linked card. */
export async function recoverGoogleOwnerSession(token: string, cardId: string, database?: any) {
  const db = requireDatabase(database);
  const grant = await db
    .prepare("DELETE FROM google_recovery_grants WHERE token_hash = ?1 AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') RETURNING google_sub")
    .bind(await hashToken(token))
    .first<{ google_sub: string }>();
  if (!grant) return null;
  const card = await db
    .prepare("SELECT c.id, c.public_slug FROM google_owner_accounts g JOIN nfc_cards c ON c.id = g.card_id JOIN owner_credentials oc ON oc.card_id = c.id WHERE g.google_sub = ?1 AND g.card_id = ?2 AND g.email_verified = 1 AND c.status = 'active' AND oc.claimed_at IS NOT NULL")
    .bind(grant.google_sub, cardId)
    .first<{ id: string; public_slug: string | null }>();
  if (!card) return null;
  const session = await prepareOwnerSession(card.id);
  await db
    .prepare("INSERT INTO owner_sessions (id, card_id, token_hash, expires_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(session.session.sessionId, session.session.cardId, session.tokenHash, session.session.expiresAt)
    .run();
  return { ...session, publicSlug: card.public_slug };
}
// Do not use email to map ownership. The subject is the only identity key returned to callers.
