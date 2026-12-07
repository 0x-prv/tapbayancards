import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canSubmitRecovery } from "../src/components/owner/recovery-flow.ts";
import { claimOwnerRecoveryToken, OWNER_RECOVERY_TTL_SECONDS } from "../src/lib/db/owner-recovery.ts";
import { hashToken } from "../src/lib/auth/token-hash.ts";
import { OWNER_SESSION_TTL_SECONDS } from "../src/lib/auth/owner-session-token.ts";

const recoveryForm = readFileSync(new URL("../src/components/owner/recovery-form.tsx", import.meta.url), "utf8");

test("recovery page render does not consume the token", () => {
  assert.doesNotMatch(recoveryForm, /useEffect/);
  assert.match(recoveryForm, /async function restoreAccess/);
  assert.match(recoveryForm, /onClick=\{\(\) => void restoreAccess\(\)\}/);
  assert.match(recoveryForm, /Claim Ownership/);
  assert.match(recoveryForm, /router\.replace\(`\/card\/\$\{encodeURIComponent\(body\.slug\)\}`\)/);
  assert.ok(recoveryForm.indexOf("async function restoreAccess") < recoveryForm.indexOf("fetch(\"/api/owner/recover\""));
});

test("recovery confirmation is the only submit path and locks repeated attempts", () => {
  assert.equal(canSubmitRecovery("recovery-token", "idle", false), true);
  assert.equal(canSubmitRecovery(null, "idle", false), false);
  assert.equal(canSubmitRecovery("recovery-token", "submitting", false), false);
  assert.equal(canSubmitRecovery("recovery-token", "success", false), false);
  assert.equal(canSubmitRecovery("recovery-token", "idle", true), false);
  assert.match(recoveryForm, /submissionLock\.current = true/);
  assert.match(recoveryForm, /submissionLock\.current\)/);
});

function recoveryDatabase(state: { expired?: boolean; used?: boolean; active?: boolean } = {}) {
  let used = Boolean(state.used);
  const profileRecord = { id: "profile-1", slug: "owner-public-card", name: "Existing Owner" };
  const ownerCredential = { id: "credential-1", claimedAt: "2025-01-01T00:00:00.000Z" };
  const cardRecord = { id: "card-1", publicSlug: "owner-public-card", status: state.active === false ? "revoked" : "active" };
  const batches: string[][] = [];
  const sessions: Array<{ id: string; cardId: string; tokenHash: string; expiresAt: string }> = [];
  const database = {
    prepare(sql: string) {
      return {
        sql,
        values: [] as unknown[],
        bind(...values: unknown[]) { this.values = values; return this; },
        async first<T>() {
          if (sql.startsWith("SELECT r.id")) {
            if (state.expired || used || state.active === false) return null;
            return { id: "recovery-1", card_id: "card-1", public_slug: "owner-public-card", expires_at: "2099-01-01T00:00:00.000Z", used_at: null } as T;
          }
          return null;
        },
      };
    },
    async batch(statements: Array<{ sql: string; values: unknown[] }>) {
      batches.push(statements.map((statement) => statement.sql));
      const canClaim = !used && state.active !== false && !state.expired;
      if (canClaim) used = true;
      const sessionStatement = statements[1];
      if (canClaim && sessionStatement?.sql.startsWith("INSERT INTO owner_sessions") && sessionStatement.sql.includes("changes() = 1")) {
        const [id, cardId, tokenHash, expiresAt] = sessionStatement.values as [string, string, string, string];
        sessions.push({ id, cardId, tokenHash, expiresAt });
      }
      return [{ meta: { changes: canClaim ? 1 : 0 } }, { meta: { changes: canClaim ? 1 : 0 } }];
    },
    snapshot() { return { profileRecord, ownerCredential, cardRecord }; },
    sessions,
    batches,
  };
  return database;
}

test("recovery claim atomically consumes the token and issues a fresh session for the same card", async () => {
  const database = recoveryDatabase();
  const before = database.snapshot();
  const result = await claimOwnerRecoveryToken("recovery-token", database as never);
  assert.ok(result);
  assert.equal(result.cardId, "card-1");
  assert.equal(result.publicSlug, "owner-public-card");
  assert.equal(result.session.cardId, "card-1");
  assert.notEqual(result.ownerToken, "recovery-token");
  assert.equal(database.sessions.length, 1);
  assert.equal(database.sessions[0].cardId, "card-1");
  assert.equal(database.sessions[0].tokenHash, await hashToken(result.ownerToken));
  assert.notEqual(database.sessions[0].tokenHash, result.ownerToken);
  assert.ok(Date.parse(result.session.expiresAt) - Date.now() > (OWNER_SESSION_TTL_SECONDS - 5) * 1000);
  assert.equal(database.batches.length, 1);
  assert.match(database.batches[0][0], /used_at IS NULL/);
  assert.match(database.batches[0][0], /expires_at > strftime/);
  assert.match(database.batches[0][1], /changes\(\) = 1/);
  assert.deepEqual(database.snapshot(), before, "recovery must preserve card, profile, and owner credential records");
});

test("expired or already-used recovery links cannot issue owner sessions", async () => {
  for (const state of [{ expired: true }, { used: true }, { active: false }]) {
    const database = recoveryDatabase(state);
    assert.equal(await claimOwnerRecoveryToken("recovery-token", database as never), null);
    assert.equal(database.sessions.length, 0);
    assert.equal(database.batches.length, 0);
  }
});

test("recovery remains short-lived and owner authorization remains session-backed", () => {
  const ownerSession = readFileSync(new URL("../src/lib/auth/owner-session.ts", import.meta.url), "utf8");
  const ownerSessionStore = readFileSync(new URL("../src/lib/auth/owner-session-store.ts", import.meta.url), "utf8");
  const recoveryRoute = readFileSync(new URL("../src/app/api/owner/recover/route.ts", import.meta.url), "utf8");
  const ownerGuard = readFileSync(new URL("../src/lib/auth/owner-guard.ts", import.meta.url), "utf8");
  assert.equal(OWNER_RECOVERY_TTL_SECONDS, 15 * 60);
  assert.match(ownerSession, /OWNER_SESSION_TTL_SECONDS/);
  assert.match(recoveryRoute, /setOwnerSessionCookie\(response, recovery\.ownerToken/);
  assert.match(recoveryRoute, /slug: recovery\.publicSlug/);
  assert.match(ownerGuard, /getOwnerSessionFromToken/);
  assert.match(ownerSessionStore, /oc\.claimed_at IS NOT NULL/);
});

test("recovery claim does not replace credentials or revoke existing sessions", () => {
  const source = readFileSync(new URL("../src/lib/db/owner-recovery.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /UPDATE owner_credentials/);
  assert.doesNotMatch(source, /UPDATE owner_sessions|DELETE FROM owner_sessions/);
  assert.match(source, /INSERT INTO owner_sessions/);
});

test("admin recovery links remain one-time and time-limited", () => {
  const source = readFileSync(new URL("../src/lib/db/owner-recovery.ts", import.meta.url), "utf8");
  assert.match(source, /crypto\.getRandomValues\(new Uint8Array\(32\)\)/);
  assert.match(source, /OWNER_RECOVERY_TTL_SECONDS = 15 \* 60/);
  assert.match(source, /const tokenHash = await hashToken\(token\)/);
  assert.match(source, /expires_at, created_by_admin_id/);
});

