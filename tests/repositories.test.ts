import test from "node:test";
import assert from "node:assert/strict";
import { getCardBySlug } from "../src/lib/db/cards.ts";

test("card repository binds the public slug as a parameter", async () => {
  const calls: Array<{ sql: string; args: unknown[] }> = [];
  const database = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          calls.push({ sql, args });
          return { first: async () => ({ id: "card-1", card_code: "TB-1", public_slug: "marco-reyes", industry_id: "barbershop", status: "active", label: null, created_at: "now", updated_at: "now", claimed_at: null, revoked_at: null }) };
        },
      };
    },
  } as never;
  const result = await getCardBySlug("marco-reyes' OR 1=1 --", database);
  assert.equal(result?.id, "card-1");
  assert.deepEqual(calls[0]?.args, ["marco-reyes' OR 1=1 --"]);
  assert.doesNotMatch(calls[0]?.sql ?? "", /marco-reyes/);
});
