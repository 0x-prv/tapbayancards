import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { getProfileByCardId, saveOwnerProfile } from "../src/lib/db/profiles.ts";
import { profileFieldsSchema } from "../src/lib/validation/profile.ts";
import { buildProfileStatusSavePayload } from "../src/components/owner/owner-types.ts";
import type { ProfileStatus } from "../src/types/profile.ts";

type SqlValue = string | number | null | Uint8Array;
type SqliteDb = { exec(sql: string): void; prepare(sql: string): { run(...values: SqlValue[]): { changes: number }; get(...values: SqlValue[]): Record<string, unknown> | undefined; all(...values: SqlValue[]): Record<string, unknown>[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDb };

function fixture() {
  const sqlite = new DatabaseSync(":memory:"); sqlite.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(new URL("../migrations/", import.meta.url)).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  sqlite.prepare("INSERT INTO nfc_cards (id,card_code,industry_id,status) VALUES (?,?,?,?)").run("card-status", "CARD-STATUS", "barbershop", "active");
  sqlite.prepare("INSERT INTO public_profiles (id,card_id,slug,name,title,business,industry_id,appearance_mode,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run("profile-status", "card-status", "status-owner", "Owner", "Maker", "Studio", "barbershop", "light", "2020-01-01T00:00:00.000Z", "2020-01-01T00:00:00.000Z");
  const database = {
    prepare(sql: string) { let values: unknown[] = []; return { bind(...next: unknown[]) { values = next; return this; }, run() { const result = sqlite.prepare(sql).run(...values as SqlValue[]); return { meta: { changes: Number(result.changes) } }; }, first() { return sqlite.prepare(sql).get(...values as SqlValue[]) ?? null; }, all() { return { results: sqlite.prepare(sql).all(...values as SqlValue[]) }; } }; },
    async batch(statements: Array<{ run(): { meta: { changes: number } } }>) { sqlite.exec("BEGIN"); try { const results = statements.map((statement) => statement.run()); sqlite.exec("COMMIT"); return results; } catch (error) { sqlite.exec("ROLLBACK"); throw error; } },
  };
  return { sqlite, database: database as unknown as D1Database };
}

function input(profileStatus?: ProfileStatus) {
  return profileFieldsSchema.parse({ name: "Owner", title: "Maker", business: "Studio", bio: "", industry: "barbershop", contact: { phone: "123", email: "owner@example.com" }, ...(profileStatus ? { profileStatus: buildProfileStatusSavePayload(profileStatus), songOnRepeat: profileStatus.music } : {}) });
}

test("status off preserves configuration, unrelated saves preserve expiration, and explicit renewal resets it", async () => {
  const { sqlite, database } = fixture();
  let current = await getProfileByCardId("card-status", database);
  assert.equal(current?.profileStatus?.enabled, false);
  const initial: ProfileStatus = { enabled: true, type: "at-work", text: "At work", icon: "briefcase", duration: "24-hours", expiresAt: null, changed: true, music: { enabled: false, title: "", artist: "", url: "" } };
  let saved = await saveOwnerProfile("card-status", input(initial), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  const originalExpiry = saved.profile.profileStatus?.expiresAt;
  assert.ok(originalExpiry && Date.parse(originalExpiry) > Date.now());

  current = await getProfileByCardId("card-status", database);
  saved = await saveOwnerProfile("card-status", input(), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.equal(saved.profile.profileStatus?.expiresAt, originalExpiry);
  assert.equal(saved.profile.profileStatus?.enabled, true);

  current = await getProfileByCardId("card-status", database);
  saved = await saveOwnerProfile("card-status", input({ ...current!.profileStatus!, enabled: false, changed: false }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.equal(saved.profile.profileStatus?.enabled, false);
  assert.equal(saved.profile.profileStatus?.type, "at-work");
  assert.equal(saved.profile.profileStatus?.expiresAt, originalExpiry);
  assert.equal(sqlite.prepare("SELECT profile_status_enabled FROM public_profiles WHERE card_id=?").get("card-status")?.profile_status_enabled, 0);

  current = await getProfileByCardId("card-status", database);
  saved = await saveOwnerProfile("card-status", input({ ...current!.profileStatus!, enabled: true, changed: false }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.equal(saved.profile.profileStatus?.enabled, true);
  assert.equal(saved.profile.profileStatus?.expiresAt, originalExpiry);

  sqlite.prepare("UPDATE public_profiles SET profile_status_expires_at=? WHERE card_id=?").run("2000-01-01T00:00:00.000Z", "card-status");
  current = await getProfileByCardId("card-status", database);
  saved = await saveOwnerProfile("card-status", input({ ...current!.profileStatus!, enabled: true, changed: true }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.ok(saved.profile.profileStatus?.expiresAt && Date.parse(saved.profile.profileStatus.expiresAt) > Date.now());

  current = await getProfileByCardId("card-status", database);
  const song = { enabled: true, title: "Retained song", artist: "Artist", url: "https://open.spotify.com/track/example" };
  saved = await saveOwnerProfile("card-status", input({ ...current!.profileStatus!, enabled: false, type: null, text: "", changed: true, music: song }), [], "owner-session", database, { expectedUpdatedAt: current!.updatedAt });
  assert.equal(saved.profile.profileStatus?.enabled, false);
  assert.equal(saved.profile.profileStatus?.type, null);
  assert.deepEqual(saved.profile.profileStatus?.music, song);
  assert.equal(saved.profile.songOnRepeat?.title, song.title);
});
