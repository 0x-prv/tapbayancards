import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hashToken } from "../src/lib/auth/token-hash.ts";
import { prepareOwnerSession } from "../src/lib/auth/owner-session-token.ts";
import { getOwnerSessionFromToken, hashOwnerToken } from "../src/lib/auth/owner-session-store.ts";
import { OWNER_SESSION_COOKIE, setOwnerSessionCookie } from "../src/lib/auth/owner-session-cookie.ts";
import { ownerClaimSchema } from "../src/lib/validation/owner.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { claimCard, ClaimConflictError, ClaimRejectedError } from "../src/lib/db/owner-claims.ts";
import { hashActivationSecret } from "../src/lib/nfc/provisioning.ts";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";

const minimalProfile = { name: "Alex Rivera", title: "Designer", business: "Rivera Studio", bio: "", industry: "default", contact: { phone: "+639171234567", email: "alex@example.com" } };
const validProfile = profileFieldsSchema.parse(minimalProfile);

function claimDatabase(secretHash: string, initialStatus: "unclaimed" | "revoked" = "unclaimed") {
  const state = { status: initialStatus as "unclaimed" | "active" | "revoked", credentialIds: new Set<string>(), sessions: 0, profiles: 0 };
  const database = {
    prepare(query: string) {
      let values: unknown[] = [];
      const statement = {
        query,
        get values() { return values; },
        bind(...args: unknown[]) { values = args; return statement; },
        async first<T>() {
          if (query.includes("activation_secret_hash = ?2")) {
            return (values[1] === secretHash && state.status === "unclaimed") ? { id: values[0], status: state.status, public_slug: "alex" } as T : null;
          }
          if (query.includes("LEFT JOIN owner_credentials")) return { status: state.status, claimed_at: state.status === "active" ? "claimed" : null } as T;
          return null;
        },
        async run() { return { success: true, meta: { changes: 1 } }; },
      };
      return statement as unknown as D1PreparedStatement;
    },
    async batch(statements: D1PreparedStatement[]) {
      const changes: number[] = [];
      for (const item of statements as unknown as Array<{ query: string; values: unknown[] }>) {
        if (item.query.startsWith("INSERT INTO owner_credentials")) {
          const id = String(item.values[0]);
          if (state.status === "unclaimed") { state.credentialIds.add(id); changes.push(1); } else changes.push(0);
        } else if (item.query.startsWith("INSERT INTO public_profiles")) {
          const inserted = state.status === "unclaimed" && state.credentialIds.size > 0;
          if (inserted) state.profiles++;
          changes.push(inserted ? 1 : 0);
        } else if (item.query.startsWith("UPDATE nfc_cards")) {
          const updated = state.status === "unclaimed";
          if (updated) state.status = "active";
          changes.push(updated ? 1 : 0);
        } else if (item.query.startsWith("INSERT INTO owner_sessions")) {
          const inserted = state.status === "active" && state.credentialIds.has(String(item.values[5]));
          if (inserted) state.sessions++;
          changes.push(inserted ? 1 : 0);
        } else if (item.query.startsWith("INSERT INTO audit_logs")) changes.push(state.status === "active" ? 1 : 0);
        else changes.push(0);
      }
      return changes.map((count) => ({ success: true, meta: { changes: count } }));
    },
  };
  return { database: database as unknown as D1Database, state };
}

test("owner session tokens are hashed and never equal the raw token", async () => {
  const token = "owner-session-token-for-test";
  const hash = await hashToken(token);
  assert.notEqual(hash, token);
  assert.notEqual(hash, await hashToken("different-token"));
});

test("claim requires explicit possession confirmation and validates profile input", () => {
  const invalid = ownerClaimSchema.safeParse({ cardId: "card", secret: "short", confirmPossession: false, profile: {}, socialLinks: [] });
  assert.equal(invalid.success, false);
});

test("owner session migration and claim path protect credentials", () => {
  const migration = readFileSync(new URL("../migrations/0007_owner_sessions.sql", import.meta.url), "utf8");
  const claimSource = readFileSync(new URL("../src/lib/db/owner-claims.ts", import.meta.url), "utf8");
  assert.match(migration, /token_hash TEXT NOT NULL UNIQUE/);
  assert.match(migration, /revoked_at TEXT/);
  assert.match(claimSource, /activation_secret_hash = \?4/);
  assert.match(claimSource, /status = 'unclaimed'/);
  assert.doesNotMatch(claimSource, /console\.(log|error).*secret/i);
});

test("owner sessions require active, claimed cards and expire or revoke server-side", () => {
  const source = readFileSync(new URL("../src/lib/auth/owner-session-store.ts", import.meta.url), "utf8");
  assert.match(source, /s\.revoked_at IS NULL/);
  assert.match(source, /s\.expires_at >/);
  assert.match(source, /c\.status = 'active'/);
  assert.match(source, /oc\.claimed_at IS NOT NULL/);
});

test("owner claim throttling is D1-backed and not in-memory", () => {
  const source = readFileSync(new URL("../src/lib/db/owner-rate-limit.ts", import.meta.url), "utf8");
  assert.match(source, /owner_claim_attempts/);
  assert.match(source, /blocked_until/);
  assert.match(source, /ON CONFLICT/);
});

test("public profile and owner mutations are server-side guarded", () => {
  const profileRoute = readFileSync(new URL("../src/app/api/owner/profile/route.ts", import.meta.url), "utf8");
  const publicPage = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(profileRoute, /requireOwnerRequest/);
  assert.match(profileRoute, /ownerProfileUpdateSchema/);
  // The page and its metadata both read through the shared loader, which hides inactive cards.
  const profileLoader = readFileSync(new URL("../src/lib/public-profile-page.ts", import.meta.url), "utf8");
  assert.match(publicPage, /loadPublicProfileMetadata\(slug\)/);
  assert.match(profileLoader, /card\.status !== "active"/);
});

test("activation atomically creates exactly one owner, profile, and persistent session under repeated concurrent submissions", async () => {
  const secret = "activation-secret-for-a-physical-card";
  const hash = await hashActivationSecret(secret);
  const { database, state } = claimDatabase(hash);
  const payload = { cardId: "card-1", secret, profile: validProfile, socialLinks: [] };
  const attempts = await Promise.allSettled([claimCard(payload, database), claimCard(payload, database)]);
  assert.equal(attempts.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(attempts.filter((item) => item.status === "rejected" && item.reason instanceof ClaimConflictError).length, 1);
  assert.equal(state.status, "active");
  assert.equal(state.profiles, 1);
  assert.equal(state.sessions, 1);
});

test("invalid activation credentials and revoked cards cannot establish ownership", async () => {
  const secret = "activation-secret-for-a-physical-card";
  const hash = await hashActivationSecret(secret);
  const invalid = claimDatabase(hash);
  await assert.rejects(claimCard({ cardId: "card-1", secret: "wrong-secret", profile: validProfile, socialLinks: [] }, invalid.database), ClaimRejectedError);
  assert.equal(invalid.state.sessions, 0);
  const revoked = claimDatabase(hash, "revoked");
  await assert.rejects(claimCard({ cardId: "card-1", secret, profile: validProfile, socialLinks: [] }, revoked.database), ClaimRejectedError);
  assert.equal(revoked.state.sessions, 0);
});

test("owner sessions verify from shared persistent data across fresh database adapters", async () => {
  const prepared = await prepareOwnerSession("card-persistent");
  const persistent = { hash: prepared.tokenHash, id: prepared.session.sessionId, expiresAt: prepared.session.expiresAt, revoked: false, status: "active", claimed: true };
  const adapter = () => ({ prepare(_query: string) { let args: unknown[] = []; const statement = { bind(...values: unknown[]) { args = values; return statement; }, async first<T>() { return args[0] === persistent.hash && !persistent.revoked && persistent.expiresAt > new Date().toISOString() && persistent.status === "active" && persistent.claimed ? { session_id: persistent.id, card_id: "card-persistent", expires_at: persistent.expiresAt } as T : null; } }; return statement; } }) as unknown as D1Database;
  assert.deepEqual(await getOwnerSessionFromToken(prepared.token, adapter()), prepared.session);
  assert.deepEqual(await getOwnerSessionFromToken(prepared.token, adapter()), prepared.session);
  assert.equal(await hashOwnerToken(prepared.token), persistent.hash);
  persistent.expiresAt = new Date(Date.now() - 1000).toISOString();
  assert.equal(await getOwnerSessionFromToken(prepared.token, adapter()), null);
  persistent.expiresAt = prepared.session.expiresAt;
  persistent.status = "revoked";
  assert.equal(await getOwnerSessionFromToken(prepared.token, adapter()), null);
  persistent.status = "active";
  persistent.revoked = true;
  assert.equal(await getOwnerSessionFromToken(prepared.token, adapter()), null);
});

test("owner cookies remain host-only, HttpOnly, SameSite Lax, and secure on HTTPS", () => {
  const response = new Response();
  setOwnerSessionCookie(response, "session-token", "https://tapbayan.example/card/alex");
  const cookie = response.headers.get("set-cookie") ?? "";
  assert.match(cookie, new RegExp(`^${OWNER_SESSION_COOKIE}=`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /Path=\//);
  assert.doesNotMatch(cookie, /Domain=/i);
});

test("owner session response excludes internal identifiers and private resume storage keys", () => {
  const route = readFileSync(new URL("../src/app/api/owner/session/route.ts", import.meta.url), "utf8");
  assert.match(route, /profile: \{ \.\.\.ownerProfile, resume: safeResume \}/);
  assert.match(route, /fileName: profile\.resume\.fileName, title: profile\.resume\.title, isPublic: profile\.resume\.isPublic/);
  assert.doesNotMatch(route, /storageKey:/);
  assert.doesNotMatch(route, /session: \{ cardId:/);
});
