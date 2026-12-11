import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { NextRequest } from "next/server";
import type { D1Database } from "@cloudflare/workers-types";
import { buildOwnerRecoveryUrl } from "../src/lib/nfc/provisioning.ts";
import { createOwnerRecoveryToken } from "../src/lib/db/owner-recovery.ts";
import { createGoogleRecoveryGrant } from "../src/lib/auth/google-oauth.ts";
import { getOwnerSessionFromToken, OWNER_SESSION_COOKIE } from "../src/lib/auth/owner-session.ts";
import { POST as recoverWithLink } from "../src/app/api/owner/recover/route.ts";
import { GET as listGoogleCards, POST as recoverWithGoogle } from "../src/app/api/auth/google/recovery/route.ts";

type SqlValue = string | number | null;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

const ORIGIN = "https://cards.example";
const GRANT_COOKIE = "tapbayan_google_recovery";

// Two claimed, active cards with different owners, plus an unclaimed card, all
// on the real migrated schema, so the tests exercise the real SQL.
function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  sqlite.prepare("INSERT INTO admin_users (id,email,password_hash) VALUES ('admin-1','admin@example.test','hash')").run();
  for (const [id, slug, status, claimed] of [["card-a", "owner-a", "active", true], ["card-b", "owner-b", "active", true], ["card-c", null, "unclaimed", false]] as const) {
    sqlite.prepare("INSERT INTO nfc_cards (id,card_code,public_slug,industry_id,status) VALUES (?,?,?,?,?)").run(id, id.toUpperCase(), slug, "barbershop", status);
    sqlite.prepare("INSERT INTO owner_credentials (id,card_id,credential_hash,claimed_at) VALUES (?,?,?,?)").run(`credential-${id}`, id, `hash-${id}`, claimed ? "2026-01-01T00:00:00.000Z" : null);
  }
  const database = {
    prepare(sql: string) {
      let values: unknown[] = [];
      return {
        bind(...next: unknown[]) { values = next; return this; },
        run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; },
        first() { return sqlite.prepare(sql).get(...values as SqlValue[]) ?? null; },
        all() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) }; },
      };
    },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) {
      sqlite.exec("BEGIN");
      try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  return { sqlite, database: database as unknown as D1Database };
}

async function withDatabase<T>(database: D1Database, run: () => Promise<T>): Promise<T> {
  const contextKey = Symbol.for("__cloudflare-context__");
  const prior = (globalThis as Record<PropertyKey, unknown>)[contextKey];
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database } };
  try { return await run(); } finally {
    if (prior === undefined) delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    else (globalThis as Record<PropertyKey, unknown>)[contextKey] = prior;
  }
}

function ownerTokenFrom(response: Response): string | undefined {
  const cookie = response.headers.get("set-cookie") ?? "";
  const match = cookie.match(new RegExp(`${OWNER_SESSION_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

function linkRequest(token: string, address = "198.51.100.10") {
  return new NextRequest(`${ORIGIN}/api/owner/recover`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json", "cf-connecting-ip": address }, body: JSON.stringify({ token }) });
}

test("admin recovery links open the working recovery page and keep the token intact", () => {
  const token = "Ab-_".repeat(11);
  const url = new URL(buildOwnerRecoveryUrl(new URL(ORIGIN), token));
  assert.equal(url.origin, ORIGIN);
  assert.equal(url.pathname, "/recover");
  assert.equal(url.searchParams.get("token"), token);
  assert.doesNotMatch(url.toString(), /\/edit\//);
});

test("an admin recovery link signs the owner in to that card only, once", async () => {
  const { sqlite, database } = fixture();
  const { token } = await createOwnerRecoveryToken("card-a", "admin-1", database);
  await withDatabase(database, async () => {
    const response = await recoverWithLink(linkRequest(token));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body, { success: true, slug: "owner-a" });
    const session = await getOwnerSessionFromToken(ownerTokenFrom(response), database);
    assert.equal(session?.cardId, "card-a");

    const replay = await recoverWithLink(linkRequest(token));
    assert.equal(replay.status, 401);
    assert.equal(ownerTokenFrom(replay), undefined);
  });
  const sessions = sqlite.prepare("SELECT card_id FROM owner_sessions").all();
  assert.deepEqual(sessions.map((row) => row.card_id), ["card-a"]);
  assert.equal(sqlite.prepare("SELECT credential_hash FROM owner_credentials WHERE card_id='card-a'").get()?.credential_hash, "hash-card-a");
});

test("recovery links cannot be used for unclaimed cards, other origins, or after expiry", async () => {
  const { sqlite, database } = fixture();
  await assert.rejects(createOwnerRecoveryToken("card-c", "admin-1", database), /active, claimed card/);
  const { token } = await createOwnerRecoveryToken("card-b", "admin-1", database);
  await withDatabase(database, async () => {
    const crossSite = new NextRequest(`${ORIGIN}/api/owner/recover`, { method: "POST", headers: { origin: "https://attacker.example", "content-type": "application/json" }, body: JSON.stringify({ token }) });
    assert.equal((await recoverWithLink(crossSite)).status, 403);
    sqlite.prepare("UPDATE owner_recovery_tokens SET expires_at='2020-01-01T00:00:00.000Z'").run();
    assert.equal((await recoverWithLink(linkRequest(token))).status, 401);
  });
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM owner_sessions").get()?.n, 0);
});

test("a new recovery link replaces any earlier unused link for the same card", async () => {
  const { database } = fixture();
  const first = await createOwnerRecoveryToken("card-a", "admin-1", database);
  const second = await createOwnerRecoveryToken("card-a", "admin-1", database);
  await withDatabase(database, async () => {
    assert.equal((await recoverWithLink(linkRequest(first.token, "198.51.100.20"))).status, 401);
    assert.equal((await recoverWithLink(linkRequest(second.token, "198.51.100.20"))).status, 200);
  });
});

test("Google recovery lists only the cards linked to that Google account and signs in to the chosen one", async () => {
  const { sqlite, database } = fixture();
  sqlite.prepare("INSERT INTO google_owner_accounts (card_id,google_sub,email_verified,linked_at) VALUES ('card-a','google-owner-a',1,'2026-01-01T00:00:00.000Z')").run();
  sqlite.prepare("INSERT INTO google_owner_accounts (card_id,google_sub,email_verified,linked_at) VALUES ('card-b','google-owner-b',1,'2026-01-01T00:00:00.000Z')").run();
  const grant = await createGoogleRecoveryGrant("google-owner-a", database);
  const cookie = `${GRANT_COOKIE}=${grant}`;
  await withDatabase(database, async () => {
    const list = await listGoogleCards(new NextRequest(`${ORIGIN}/api/auth/google/recovery`, { headers: { cookie } }));
    assert.equal(list.status, 200);
    assert.deepEqual(await list.json(), { success: true, cards: [{ index: 0, label: "/card/owner-a" }] });

    // Index 1 does not exist for this account, so nothing of card B is reachable.
    const outOfRange = await recoverWithGoogle(new NextRequest(`${ORIGIN}/api/auth/google/recovery`, { method: "POST", headers: { cookie, origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ index: 1 }) }));
    assert.equal(outOfRange.status, 401);
    assert.equal(ownerTokenFrom(outOfRange), undefined);

    const chosen = await recoverWithGoogle(new NextRequest(`${ORIGIN}/api/auth/google/recovery`, { method: "POST", headers: { cookie, origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }));
    assert.equal(chosen.status, 200);
    assert.deepEqual(await chosen.json(), { success: true, slug: "owner-a" });
    const session = await getOwnerSessionFromToken(ownerTokenFrom(chosen), database);
    assert.equal(session?.cardId, "card-a");
    // Both cookies must survive: the owner session and the cleared grant.
    const setCookies = chosen.headers.getSetCookie();
    assert.ok(setCookies.some((value) => value.startsWith(`${OWNER_SESSION_COOKIE}=`) && value.includes("HttpOnly")));
    assert.ok(setCookies.some((value) => value.startsWith(`${GRANT_COOKIE}=;`) && /Max-Age=0/i.test(value)));

    // The grant is one-time: replaying the cookie lists and restores nothing.
    const replay = await listGoogleCards(new NextRequest(`${ORIGIN}/api/auth/google/recovery`, { headers: { cookie } }));
    assert.equal(replay.status, 401);
  });
  assert.deepEqual(sqlite.prepare("SELECT card_id FROM owner_sessions").all().map((row) => row.card_id), ["card-a"]);
});

test("Google recovery rejects a missing grant and cross-site restore requests", async () => {
  const { sqlite, database } = fixture();
  sqlite.prepare("INSERT INTO google_owner_accounts (card_id,google_sub,email_verified) VALUES ('card-a','google-owner-a',1)").run();
  const grant = await createGoogleRecoveryGrant("google-owner-a", database);
  await withDatabase(database, async () => {
    assert.equal((await listGoogleCards(new NextRequest(`${ORIGIN}/api/auth/google/recovery`))).status, 401);
    const crossSite = await recoverWithGoogle(new NextRequest(`${ORIGIN}/api/auth/google/recovery`, { method: "POST", headers: { cookie: `${GRANT_COOKIE}=${grant}`, origin: "https://attacker.example", "content-type": "application/json" }, body: JSON.stringify({ index: 0 }) }));
    assert.equal(crossSite.status, 403);
  });
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM owner_sessions").get()?.n, 0);
});

test("the recovery page renders the recovery form instead of a Google loop or a stub", () => {
  const page = readFileSync(new URL("../src/app/recover/page.tsx", import.meta.url), "utf8");
  const legacy = readFileSync(new URL("../src/app/(owner)/edit/[token]/page.tsx", import.meta.url), "utf8");
  const form = readFileSync(new URL("../src/components/owner/recovery-form.tsx", import.meta.url), "utf8");
  assert.match(page, /<Suspense[\s\S]*<RecoveryForm \/>/);
  assert.match(page, /referrer: "no-referrer"/);
  assert.match(page, /index: false/);
  assert.doesNotMatch(legacy, /coming next/i);
  assert.match(legacy, /redirect\(`\/recover\?token=\$\{encodeURIComponent\(token\)\}`\)/);
  assert.match(legacy, /referrer: "no-referrer"/);
  // A failed Google callback carries method=google too; it must show its
  // message on the landing instead of reopening the card picker.
  assert.match(form, /searchParams\.get\("method"\) === "google" && !googleFailure/);
  assert.match(form, /googleFailure === "rate-limited"/);
  assert.match(form, /googleFailure === "already-linked"/);
  assert.match(form, /Show my linked cards/);
});

test("Google recovery only offers cards that have a public profile to open", () => {
  const oauth = readFileSync(new URL("../src/lib/auth/google-oauth.ts", import.meta.url), "utf8");
  const listQuery = oauth.match(/SELECT c\.id AS card_id[^"]+/)?.[0] ?? "";
  const restoreQuery = oauth.match(/SELECT c\.id, c\.public_slug FROM google_owner_accounts[^"]+/)?.[0] ?? "";
  assert.match(listQuery, /c\.public_slug IS NOT NULL/);
  assert.match(restoreQuery, /c\.public_slug IS NOT NULL/);
  assert.match(restoreQuery, /g\.card_id = \?2/);
});
