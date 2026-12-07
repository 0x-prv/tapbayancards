import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { D1Database } from "@cloudflare/workers-types";
import { getProfileViewStats, recordProfileView, setProfileViewVisibility } from "../src/lib/db/profile-views.ts";

class ViewStatement {
  values: unknown[] = [];
  private db: ViewDatabase;
  sql: string;
  constructor(db: ViewDatabase, sql: string) { this.db = db; this.sql = sql; }
  bind(...values: unknown[]) { this.values = values; return this; }
  async first<T>() {
    if (this.db.failReads) throw new Error("read failure");
    if (this.sql.includes("profile_view_count")) return (this.db.active ? { profile_view_count: this.db.total, show_profile_views: Number(this.db.visible) } : null) as T | null;
    return null;
  }
  async run() {
    if (this.sql.startsWith("UPDATE public_profiles SET show_profile_views")) {
      if (!this.db.ownerSessionValid || this.values[2] !== "verified-session") return { meta: { changes: 0 } };
      this.db.visible = this.values[0] === 1; return { meta: { changes: 1 } };
    }
    return { meta: { changes: 1 } };
  }
}

class ViewDatabase {
  total = 0;
  visible = true;
  active = true;
  ownerSessionValid = true;
  failWrites = false;
  failReads = false;
  keys = new Map<string, string>();
  prepare(sql: string) { return new ViewStatement(this, sql); }
  async batch(statements: ViewStatement[]) {
    if (this.failWrites) throw new Error("write failure");
    let lastChanges = 0;
    for (const statement of statements) {
      const [cardId, keyHash, expiresAt] = statement.values;
      if (statement.sql.startsWith("DELETE FROM profile_view_dedup")) {
        if (statement.sql.includes("ORDER BY expires_at")) {
          const [card, incomingKey, maximum] = statement.values;
          const entries = [...this.keys.entries()].filter(([key]) => key.startsWith(`${String(card)}:`));
          if (entries.length >= Number(maximum) && !this.keys.has(`${String(card)}:${String(incomingKey)}`)) {
            entries.sort((a, b) => a[1].localeCompare(b[1]));
            if (entries[0]) this.keys.delete(entries[0][0]);
          }
        }
        lastChanges = 0;
      } else if (statement.sql.startsWith("INSERT OR IGNORE INTO profile_view_dedup")) {
        const key = `${String(cardId)}:${String(keyHash)}`;
        if (this.active && this.keys.size < Number(statement.values[3]) && !this.keys.has(key)) { this.keys.set(key, String(expiresAt)); lastChanges = 1; }
        else lastChanges = 0;
      } else if (statement.sql.startsWith("UPDATE public_profiles SET profile_view_count")) {
        if (lastChanges === 1 && this.active) this.total += 1;
        lastChanges = 1;
      }
    }
    return statements.map(() => ({ meta: { changes: 1 } }));
  }
}
const asD1 = (db: ViewDatabase) => db as unknown as D1Database;

test("counts one main-profile visit per network address per UTC day and allows later-day views", async () => {
  const prior = process.env.PROFILE_VIEWS_HASH_SECRET;
  process.env.PROFILE_VIEWS_HASH_SECRET = "test-only-hmac-secret-that-is-long-enough";
  try {
    const db = new ViewDatabase();
    const now = new Date("2026-11-25T08:00:00Z");
    await recordProfileView("card-1", { networkAddress: "203.0.113.8", now }, asD1(db));
    await recordProfileView("card-1", { networkAddress: "203.0.113.8", now: new Date("2026-11-25T18:00:00Z") }, asD1(db));
    assert.equal(db.total, 1);
    await recordProfileView("card-1", { networkAddress: "203.0.113.9", now }, asD1(db));
    assert.equal(db.total, 2);
    await recordProfileView("card-1", { networkAddress: "203.0.113.8", now: new Date("2026-11-26T00:01:00Z") }, asD1(db));
    assert.equal(db.total, 3);
    assert.equal(db.keys.size, 3);
  } finally {
    if (prior === undefined) delete process.env.PROFILE_VIEWS_HASH_SECRET;
    else process.env.PROFILE_VIEWS_HASH_SECRET = prior;
  }
});

test("excludes verified owners and counts continue while public visibility is off", async () => {
  const prior = process.env.PROFILE_VIEWS_HASH_SECRET;
  process.env.PROFILE_VIEWS_HASH_SECRET = "test-only-hmac-secret-that-is-long-enough";
  try {
    const db = new ViewDatabase();
    await recordProfileView("card-1", { networkAddress: "203.0.113.8", exclude: true }, asD1(db));
    assert.equal(db.total, 0);
    assert.equal(db.keys.size, 0);
    assert.equal(await setProfileViewVisibility({ cardId: "card-1", ownerSessionId: "verified-session", visible: false }, asD1(db)), true);
    await recordProfileView("card-1", { networkAddress: "203.0.113.8" }, asD1(db));
    const stats = await getProfileViewStats("card-1", asD1(db));
    assert.deepEqual(stats, { totalViews: 1, showProfileViews: false });
  } finally {
    if (prior === undefined) delete process.env.PROFILE_VIEWS_HASH_SECRET;
    else process.env.PROFILE_VIEWS_HASH_SECRET = prior;
  }
});

test("visibility changes require a live verified owner session", async () => {
  const db = new ViewDatabase(); db.ownerSessionValid = false;
  assert.equal(await setProfileViewVisibility({ cardId: "card-1", ownerSessionId: "attacker", visible: false }, asD1(db)), false);
  assert.equal(db.visible, true);
  const route = readFileSync(new URL("../src/app/api/owner/profile/views/route.ts", import.meta.url), "utf8");
  assert.match(route, /requireOwnerRequest\(request\)/);
  assert.match(route, /session\.sessionId/);
});

test("only the main public-card route records views; section routes and owner dashboard do not", () => {
  const main = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
  const section = readFileSync(new URL("../src/app/(public)/card/[slug]/[section]/page.tsx", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/components/owner/owner-dashboard.tsx", import.meta.url), "utf8");
  assert.match(main, /recordProfileView/);
  assert.match(main, /loaded\.cardId && !isOwner/);
  assert.doesNotMatch(section, /recordProfileView/);
  assert.doesNotMatch(dashboard, /recordProfileView/);
});

test("a failed counter write preserves the existing total and tracking-read failures remain isolated by the public route", async () => {
  const prior = process.env.PROFILE_VIEWS_HASH_SECRET;
  process.env.PROFILE_VIEWS_HASH_SECRET = "test-only-hmac-secret-that-is-long-enough";
  try {
    const db = new ViewDatabase(); db.total = 27; db.failWrites = true;
    assert.deepEqual(await recordProfileView("card-1", { networkAddress: "203.0.113.8" }, asD1(db)), { totalViews: 27, showProfileViews: true });
    db.failReads = true;
    await assert.rejects(getProfileViewStats("card-1", asD1(db)), /read failure/);
    const route = readFileSync(new URL("../src/app/(public)/card/[slug]/page.tsx", import.meta.url), "utf8");
    assert.match(route, /catch\s*\{\s*\/\/ Counting and its read path are best-effort/);
  } finally {
    if (prior === undefined) delete process.env.PROFILE_VIEWS_HASH_SECRET;
    else process.env.PROFILE_VIEWS_HASH_SECRET = prior;
  }
});

test("deduplication storage stays capped while new daily visitors can still be counted", async () => {
  const prior = process.env.PROFILE_VIEWS_HASH_SECRET;
  process.env.PROFILE_VIEWS_HASH_SECRET = "test-only-hmac-secret-that-is-long-enough";
  try {
    const db = new ViewDatabase();
    for (let index = 0; index < 10_000; index += 1) db.keys.set(`card-1:key-${index}`, "2026-11-26T00:00:00.000Z");
    await recordProfileView("card-1", { networkAddress: "203.0.113.99", now: new Date("2026-11-25T12:00:00Z") }, asD1(db));
    assert.equal(db.keys.size, 10_000);
    assert.equal(db.total, 1);
  } finally {
    if (prior === undefined) delete process.env.PROFILE_VIEWS_HASH_SECRET;
    else process.env.PROFILE_VIEWS_HASH_SECRET = prior;
  }
});

test("missing view hash secret skips tracking rather than storing unhashed visitor identifiers", async () => {
  const prior = process.env.PROFILE_VIEWS_HASH_SECRET;
  delete process.env.PROFILE_VIEWS_HASH_SECRET;
  try {
    const db = new ViewDatabase();
    await recordProfileView("card-1", { networkAddress: "203.0.113.99" }, asD1(db));
    assert.equal(db.total, 0);
    assert.equal(db.keys.size, 0);
  } finally {
    if (prior !== undefined) process.env.PROFILE_VIEWS_HASH_SECRET = prior;
  }
});
