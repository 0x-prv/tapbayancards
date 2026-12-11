import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { NextRequest } from "next/server";
import { deleteReview, listOwnerReviews, listPublicReviews, setReviewStatus, submitReview } from "../src/lib/db/reviews.ts";
import { reviewSubmissionSchema } from "../src/lib/validation/reviews.ts";
import { filterPublicProfileSections, getProfileNavigationSections } from "../src/lib/profile-sections.ts";
import { createDefaultSectionConfig } from "../src/types/profile-sections.ts";
import { profileSectionsConfigSchema } from "../src/lib/validation/profile-sections.ts";
import { summarizeReviews, REVIEW_APPROVED_LIMIT } from "../src/types/reviews.ts";
import { POST as submitRoute } from "../src/app/api/reviews/[slug]/route.ts";
import { GET as ownerListRoute } from "../src/app/api/owner/reviews/route.ts";
import { PATCH as ownerPatchRoute } from "../src/app/api/owner/reviews/[reviewId]/route.ts";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; close(): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number | bigint }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

process.env.CONTACT_EXCHANGE_RATE_SECRET = "test-secret-that-is-at-least-32-characters-long";

function sectionsJson(reviewsEnabled: boolean): string {
  const config = createDefaultSectionConfig();
  config.sections = config.sections.map((section) => section.id === "reviews" ? { ...section, enabled: reviewsEnabled } : section);
  return JSON.stringify(config);
}

function createFixture() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  for (const [cardId, slug, enabled] of [["card-a", "owner-a", true], ["card-b", "owner-b", true], ["card-off", "owner-off", false]] as const) {
    sqlite.prepare("INSERT INTO nfc_cards (id, card_code, industry_id, status) VALUES (?, ?, 'freelancer', 'active')").run(cardId, cardId.toUpperCase());
    sqlite.prepare("INSERT INTO public_profiles (id, card_id, slug, name, title, business, industry_id, sections_config_json, created_at, updated_at) VALUES (?, ?, ?, 'Owner', 'Maker', 'Studio', 'freelancer', ?, '2020-01-01', '2020-01-01')").run(`profile-${cardId}`, cardId, slug, sectionsJson(enabled));
  }
  type Statement = { sql: string; values: unknown[]; bind(...next: unknown[]): Statement; run(): { meta: { changes: number } }; first<T>(): T | null; all<T>(): { results: T[] } };
  const prepare = (sql: string): Statement => ({
    sql, values: [],
    bind(...next: unknown[]) { this.values = next; return this; },
    run() { return { meta: { changes: Number(sqlite.prepare(this.sql).run(...this.values as SqlValue[]).changes) } }; },
    first<T>() { return (sqlite.prepare(this.sql).get(...this.values as SqlValue[]) ?? null) as T | null; },
    all<T>() { return { results: sqlite.prepare(this.sql).all(...this.values as SqlValue[]) as T[] }; },
  });
  const database = {
    prepare,
    // D1 runs a batch as one transaction.
    async batch(statements: Statement[]) {
      sqlite.exec("BEGIN");
      try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; }
      catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  return { sqlite, database: database as unknown as D1Database };
}

let keyCounter = 0;
const key = () => `00000000-0000-4000-8000-${String(++keyCounter).padStart(12, "0")}`;
const review = (overrides: Partial<{ name: string; rating: number; feedback: string; submissionKey: string; cardId: string; networkAddress: string; now: Date }> = {}) => ({
  name: "Ana Reyes", rating: 5, feedback: `Excellent and friendly service number ${keyCounter + 1}.`, submissionKey: key(), cardId: "card-a", networkAddress: `198.51.100.${keyCounter + 1}`, ...overrides,
});

test("submission fields are validated and sanitized", () => {
  const parsed = reviewSubmissionSchema.parse({ name: "  Ana​ \n Reyes  ", rating: 4, feedback: "Great‮ work,\r\n\r\n\r\n\r\nvery   helpful team.", submissionKey: key() });
  assert.equal(parsed.name, "Ana Reyes");
  assert.equal(parsed.feedback, "Great work,\n\nvery helpful team.");
  assert.equal(parsed.website, "");
  for (const rating of [0, 6, 3.5, "5"]) assert.equal(reviewSubmissionSchema.safeParse({ name: "Ana", rating, feedback: "Helpful and kind service.", submissionKey: key() }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ name: "", rating: 5, feedback: "Helpful and kind service.", submissionKey: key() }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ name: "Ana", rating: 5, feedback: "short", submissionKey: key() }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ name: "Ana", rating: 5, feedback: "Visit https://spam.example now please", submissionKey: key() }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ name: "Ana", rating: 5, feedback: "x".repeat(1001), submissionKey: key() }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ name: "Ana", rating: 5, feedback: "Helpful and kind service.", submissionKey: "not-a-uuid" }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ name: "Ana", rating: 5, feedback: "Helpful and kind service.", submissionKey: key(), status: "approved" }).success, false, "visitors cannot set a status");
});

test("Reviews is an optional built-in section, disabled by default and appended disabled to saved configurations", () => {
  assert.equal(createDefaultSectionConfig().sections.find((section) => section.id === "reviews")?.enabled, false);
  const legacy = createDefaultSectionConfig().sections.filter((section) => section.id !== "reviews");
  const parsed = profileSectionsConfigSchema.parse({ version: 1, sections: legacy });
  assert.deepEqual(parsed.sections.at(-1), { id: "reviews", type: "reviews", title: "Reviews", icon: "star", enabled: false, order: legacy.length });
});

test("submissions are pending, idempotent, de-duplicated, and limited per network", async () => {
  const { sqlite, database } = createFixture();
  try {
    assert.equal(await submitReview(review({ cardId: "card-off" }), database), "disabled");
    const first = review({ networkAddress: "203.0.113.1" });
    assert.equal(await submitReview(first, database), "created");
    assert.equal(await submitReview(first, database), "duplicate", "a retried submission key does not create a second row");
    assert.equal(await submitReview({ ...first, submissionKey: key(), networkAddress: "203.0.113.9" }, database), "duplicate-content");
    assert.equal(await submitReview(review({ networkAddress: "203.0.113.1" }), database), "created");
    assert.equal(await submitReview(review({ networkAddress: "203.0.113.1" }), database), "pending-exists");
    assert.deepEqual((await listPublicReviews("card-a", database)).reviews, [], "pending reviews are never public");
    const owner = await listOwnerReviews("card-a", database);
    assert.equal(owner.pendingCount, 2);
    assert.equal(Number(sqlite.prepare("SELECT COUNT(*) AS total FROM profile_reviews").get()?.total), 2);

    // Network-wide rate limit across cards within one window. Expired windows are
    // pruned against the database clock, so the window must still be open in real
    // time: use one an hour ahead instead of a fixed date that eventually passes.
    const now = new Date(Date.now() + 60 * 60 * 1000);
    const network = "192.0.2.50";
    assert.equal(await submitReview(review({ cardId: "card-b", networkAddress: network, now }), database), "created");
    assert.equal(await submitReview(review({ cardId: "card-b", networkAddress: network, now }), database), "created");
    assert.equal(await submitReview(review({ cardId: "card-a", networkAddress: network, now }), database), "created");
    assert.equal(await submitReview(review({ cardId: "card-a", networkAddress: network, now }), database), "rate-limited");
  } finally { sqlite.close(); }
});

test("pending submissions are capped per card", async () => {
  const { sqlite, database } = createFixture();
  try {
    for (let index = 0; index < 10; index++) assert.equal(await submitReview(review(), database), "created");
    assert.equal(await submitReview(review(), database), "capacity");
  } finally { sqlite.close(); }
});

test("at most 5 approved reviews; rejected do not count; deleting frees a slot", async () => {
  const { sqlite, database } = createFixture();
  try {
    for (let index = 0; index < 7; index++) assert.equal(await submitReview(review({ rating: (index % 5) + 1 }), database), "created");
    const ids = (await listOwnerReviews("card-a", database)).reviews.map((item) => item.id);
    for (const id of ids.slice(0, 5)) assert.equal(await setReviewStatus({ cardId: "card-a", reviewId: id, status: "approved" }, database), "updated");
    assert.equal(await setReviewStatus({ cardId: "card-a", reviewId: ids[5]!, status: "approved" }, database), "limit", "the sixth approval is refused server-side");
    assert.equal(await submitReview(review(), database), "full", "submissions stop at 5 approved");
    const publicData = await listPublicReviews("card-a", database);
    assert.equal(publicData.reviews.length, REVIEW_APPROVED_LIMIT);
    assert.equal(publicData.acceptingSubmissions, false);

    assert.equal(await setReviewStatus({ cardId: "card-a", reviewId: ids[6]!, status: "rejected" }, database), "updated");
    assert.equal(await submitReview(review(), database), "full", "rejected reviews do not free approved slots");

    assert.equal(await deleteReview({ cardId: "card-a", reviewId: ids[0]! }, database), true);
    assert.equal((await listPublicReviews("card-a", database)).acceptingSubmissions, true);
    assert.equal(await submitReview(review(), database), "created", "a deleted approved review can be replaced");
    assert.equal(await setReviewStatus({ cardId: "card-a", reviewId: ids[5]!, status: "approved" }, database), "updated");
    assert.equal((await listPublicReviews("card-a", database)).reviews.every((item) => ids.slice(1, 6).includes(item.id)), true, "only approved reviews are public");
  } finally { sqlite.close(); }
});

test("owners can only moderate reviews on their own card", async () => {
  const { sqlite, database } = createFixture();
  try {
    assert.equal(await submitReview(review({ cardId: "card-a" }), database), "created");
    const [target] = (await listOwnerReviews("card-a", database)).reviews;
    assert.equal(await setReviewStatus({ cardId: "card-b", reviewId: target!.id, status: "approved" }, database), "not-found");
    assert.equal(await deleteReview({ cardId: "card-b", reviewId: target!.id }, database), false);
    assert.deepEqual((await listOwnerReviews("card-b", database)).reviews, []);
    assert.equal((await listOwnerReviews("card-a", database)).reviews[0]?.status, "pending");
  } finally { sqlite.close(); }
});

test("public display shows approved reviews with an average and hides the summary when empty", () => {
  assert.equal(summarizeReviews([]), null);
  assert.deepEqual(summarizeReviews([{ rating: 5 }, { rating: 4 }, { rating: 4 }]), { count: 3, average: 4.3 });
  const config = JSON.parse(sectionsJson(true)) as ReturnType<typeof createDefaultSectionConfig>;
  const reviews = { reviews: [{ id: "r1", name: "Ana", rating: 5, feedback: "Great.", createdAt: "2026-12-01T00:00:00.000Z" }], acceptingSubmissions: true };
  const base = { slug: "owner-a", name: "Owner", title: "Maker", business: "Studio", bio: "", phone: "", email: "", portfolio: [], industry: "freelancer" as const, sectionsConfig: config, reviews };
  assert.equal(getProfileNavigationSections(base).some((section) => section.id === "reviews"), true, "an enabled section shows (with the form) before any approval");
  assert.deepEqual(filterPublicProfileSections(base).reviews, reviews);
  const disabled = { ...base, sectionsConfig: JSON.parse(sectionsJson(false)) as typeof config };
  assert.equal(filterPublicProfileSections(disabled).reviews, undefined, "a disabled section strips review data");
  const renderer = readFileSync(new URL("../src/components/profile/profile-reviews.tsx", import.meta.url), "utf8");
  assert.match(renderer, /summary \? <div className="profile-review-summary">/);
});

test("routes reject cross-origin submissions, accept honeypot silently, and require an owner session", async () => {
  const { sqlite, database } = createFixture();
  const contextKey = Symbol.for("__cloudflare-context__");
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database } };
  try {
    const body = (extra: Record<string, unknown> = {}) => JSON.stringify({ name: "Ana", rating: 5, feedback: "Helpful and kind service.", submissionKey: key(), ...extra });
    const params = { params: Promise.resolve({ slug: "owner-a" }) };
    const crossOrigin = await submitRoute(new NextRequest("https://cards.test/api/reviews/owner-a", { method: "POST", headers: { origin: "https://evil.test", "content-type": "application/json" }, body: body() }), params);
    assert.equal(crossOrigin.status, 403);
    const honeypot = await submitRoute(new NextRequest("https://cards.test/api/reviews/owner-a", { method: "POST", headers: { origin: "https://cards.test", "content-type": "application/json" }, body: body({ website: "http://bot" }) }), params);
    assert.equal(honeypot.status, 202);
    const created = await submitRoute(new NextRequest("https://cards.test/api/reviews/owner-a", { method: "POST", headers: { origin: "https://cards.test", "content-type": "application/json", "cf-connecting-ip": "203.0.113.77" }, body: body() }), params);
    assert.equal(created.status, 201);
    const off = await submitRoute(new NextRequest("https://cards.test/api/reviews/owner-off", { method: "POST", headers: { origin: "https://cards.test", "content-type": "application/json" }, body: body() }), { params: Promise.resolve({ slug: "owner-off" }) });
    assert.equal(off.status, 404);
    assert.equal(Number(sqlite.prepare("SELECT COUNT(*) AS total FROM profile_reviews").get()?.total), 1, "only the genuine submission is stored");

    assert.equal((await ownerListRoute(new NextRequest("https://cards.test/api/owner/reviews"))).status, 401);
    const [stored] = (await listOwnerReviews("card-a", database)).reviews;
    const patch = await ownerPatchRoute(new NextRequest(`https://cards.test/api/owner/reviews/${stored!.id}`, { method: "PATCH", headers: { origin: "https://cards.test", "content-type": "application/json" }, body: JSON.stringify({ status: "approved" }) }), { params: Promise.resolve({ reviewId: stored!.id }) });
    assert.equal(patch.status, 401, "visitors cannot approve reviews");
    assert.equal((await listOwnerReviews("card-a", database)).reviews[0]?.status, "pending");
  } finally {
    delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    sqlite.close();
  }
});

test("concurrent submissions and approvals cannot exceed 10 pending or 5 approved per card", async () => {
  const { sqlite, database } = createFixture();
  try {
    // All requests hash first (await points), then their batches run: a
    // check-then-insert outside the transaction would let every one through.
    const submissions = await Promise.all(Array.from({ length: 15 }, () => submitReview(review(), database)));
    assert.equal(submissions.filter((result) => result === "created").length, 10);
    assert.equal(submissions.filter((result) => result === "capacity").length, 5);
    assert.equal(Number(sqlite.prepare("SELECT COUNT(*) AS total FROM profile_reviews WHERE card_id='card-a' AND status='pending'").get()?.total), 10);

    const ids = (await listOwnerReviews("card-a", database)).reviews.map((item) => item.id);
    const approvals = await Promise.all(ids.map((reviewId) => setReviewStatus({ cardId: "card-a", reviewId, status: "approved" }, database)));
    assert.equal(approvals.filter((result) => result === "updated").length, 5);
    assert.equal(approvals.filter((result) => result === "limit").length, 5);
    assert.equal(Number(sqlite.prepare("SELECT COUNT(*) AS total FROM profile_reviews WHERE card_id='card-a' AND status='approved'").get()?.total), 5);

    const afterFull = await Promise.all(Array.from({ length: 5 }, () => submitReview(review(), database)));
    assert.deepEqual(afterFull, Array(5).fill("full"));
  } finally { sqlite.close(); }
});

test("a missing or short rate secret fails submissions closed without affecting display or moderation", async () => {
  const { sqlite, database } = createFixture();
  const contextKey = Symbol.for("__cloudflare-context__");
  (globalThis as Record<PropertyKey, unknown>)[contextKey] = { env: { DB: database } };
  const secret = process.env.CONTACT_EXCHANGE_RATE_SECRET;
  try {
    assert.equal(await submitReview(review(), database), "created");
    const [stored] = (await listOwnerReviews("card-a", database)).reviews;
    for (const value of [undefined, "too-short"]) {
      if (value === undefined) delete process.env.CONTACT_EXCHANGE_RATE_SECRET; else process.env.CONTACT_EXCHANGE_RATE_SECRET = value;
      await assert.rejects(submitReview(review(), database), /not configured/);
      const response = await submitRoute(new NextRequest("https://cards.test/api/reviews/owner-a", { method: "POST", headers: { origin: "https://cards.test", "content-type": "application/json" }, body: JSON.stringify({ name: "Ana", rating: 5, feedback: "Helpful and kind service.", submissionKey: key() }) }), { params: Promise.resolve({ slug: "owner-a" }) });
      assert.equal(response.status, 503);
    }
    assert.equal(Number(sqlite.prepare("SELECT COUNT(*) AS total FROM profile_reviews").get()?.total), 1, "nothing is stored without the secret");
    assert.equal(await setReviewStatus({ cardId: "card-a", reviewId: stored!.id, status: "approved" }, database), "updated");
    assert.equal((await listPublicReviews("card-a", database)).reviews.length, 1);
  } finally {
    process.env.CONTACT_EXCHANGE_RATE_SECRET = secret;
    delete (globalThis as Record<PropertyKey, unknown>)[contextKey];
    sqlite.close();
  }
});
