import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createOwnerLink, revokeOwnerLink, exchangeOwnerLink } from "../src/lib/db/owner-links.ts";
import { hashToken } from "../src/lib/auth/token-hash.ts";

function ownerLinkDatabase() {
  let activeHash = "stored-hash";
  let revoked = false;
  const sessions: Array<{ id: string; cardId: string; tokenHash: string; expiresAt: string }> = [];
  const tokenByHash = new Map<string, string>();
  const db = {
    prepare(sql: string) {
      return {
        sql,
        values: [] as unknown[],
        bind(...values: unknown[]) { this.values = values; return this; },
        async first<T>() {
          if (sql.startsWith("SELECT c.id FROM nfc_cards")) return { id: "card-1" } as T;
          if (sql.startsWith("SELECT l.id")) {
            const [hash] = this.values as [string];
            if (revoked || hash !== activeHash) return null;
            return { id: "owner-link-1", card_id: "card-1", public_slug: "existing-profile" } as T;
          }
          return null;
        },
        async run() {
          if (sql.startsWith("UPDATE owner_links SET revoked_at")) { revoked = true; return { meta: { changes: 1 } }; }
          return { meta: { changes: 0 } };
        },
      };
    },
    async batch(statements: Array<{ sql: string; values: unknown[] }>) {
      for (const statement of statements) {
        if (statement.sql.startsWith("UPDATE owner_links SET revoked_at")) revoked = true;
        if (statement.sql.startsWith("INSERT INTO owner_links")) {
          const [, , hash] = statement.values as [string, string, string, string];
          activeHash = hash;
          revoked = false;
          tokenByHash.set(hash, "issued-token");
        }
        if (statement.sql.startsWith("INSERT INTO owner_sessions")) {
          const [id, cardId, tokenHash, expiresAt] = statement.values as [string, string, string, string];
          if (!revoked) sessions.push({ id, cardId, tokenHash, expiresAt });
        }
      }
      return statements.map((statement) => ({ meta: { changes: statement.sql.startsWith("INSERT INTO owner_sessions") ? 1 : 1 } }));
    },
    sessions,
    get activeHash() { return activeHash; },
    tokenByHash,
    async setActiveToken(token: string) { activeHash = await hashToken(token); revoked = false; },
    revoke() { revoked = true; },
  };
  return db;
}

test("permanent owner link can be reused to issue distinct fresh owner sessions", async () => {
  const db = ownerLinkDatabase();
  await db.setActiveToken("permanent-token");
  const result1 = await exchangeOwnerLink("permanent-token", db as never);
  const result2 = await exchangeOwnerLink("permanent-token", db as never);
  assert.ok(result1 && result2);
  assert.equal(result1.publicSlug, "existing-profile");
  assert.notEqual(result1.ownerToken, result2.ownerToken);
  assert.equal(db.sessions.length, 2);
  assert.equal(db.sessions[0].cardId, "card-1");
  assert.equal(db.sessions[0].tokenHash, await hashToken(result1.ownerToken));
  assert.notEqual(db.sessions[0].tokenHash, result1.ownerToken);
  assert.match(db.sessions[0].expiresAt, /T/);
});

test("owner link remains usable after an owner session expires", async () => {
  const db = ownerLinkDatabase();
  await db.setActiveToken("permanent-token");
  const expiredSession = await exchangeOwnerLink("permanent-token", db as never);
  assert.ok(expiredSession);
  db.sessions[0].expiresAt = "2000-01-01T00:00:00.000Z";
  const replacementSession = await exchangeOwnerLink("permanent-token", db as never);
  assert.ok(replacementSession);
  assert.equal(db.sessions.length, 2);
  assert.equal(replacementSession.publicSlug, expiredSession.publicSlug);
});

test("revocation disables the existing permanent owner link", async () => {
  const db = ownerLinkDatabase();
  db.revoke();
  await revokeOwnerLink("card-1", db as never);
  assert.equal(await exchangeOwnerLink("permanent-token", db as never), null);
  const source = readFileSync(new URL("../src/lib/db/owner-links.ts", import.meta.url), "utf8");
  assert.match(source, /UPDATE owner_links SET revoked_at/);
});

test("regeneration replaces the token and invalidates the earlier link", async () => {
  const db = ownerLinkDatabase();
  const oldHash = db.activeHash;
  await createOwnerLink("card-1", "admin-1", db as never);
  assert.notEqual(db.activeHash, oldHash);
  assert.equal(await exchangeOwnerLink("old-token", db as never), null);
});

test("invalid tokens cannot issue sessions and permanent-link schema stores hash only", async () => {
  const db = ownerLinkDatabase();
  assert.equal(await exchangeOwnerLink("invalid-token", db as never), null);
  assert.equal(db.sessions.length, 0);
  const migration = readFileSync(new URL("../migrations/0014_owner_links.sql", import.meta.url), "utf8");
  assert.match(migration, /token_hash TEXT NOT NULL UNIQUE/);
  assert.doesNotMatch(migration, /token TEXT/i);
});

