import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { copyText } from "../src/components/admin/clipboard.ts";
import { buildCardDirectoryQuery, getCardDirectoryPageCount } from "../src/components/admin/card-table-utils.ts";

test("card directory query trims search and preserves active filters", () => {
  assert.equal(buildCardDirectoryQuery({ page: 2, query: "  Marco Reyes  ", status: "active", industry: "barbershop" }), "page=2&pageSize=10&query=Marco+Reyes&status=active&industry=barbershop");
  assert.equal(buildCardDirectoryQuery({ page: 1, query: "", status: "all", industry: "all" }), "page=1&pageSize=10");
  assert.equal(getCardDirectoryPageCount(0), 1);
  assert.equal(getCardDirectoryPageCount(21), 3);
});

test("clipboard success and failure remain semantically distinct", async () => {
  let copied = "";
  const success = await copyText("/card/marco", { writeText: async (value) => { copied = value; } });
  assert.deepEqual(success, { success: true });
  assert.equal(copied, "/card/marco");

  const failure = await copyText("secret-value", { writeText: async () => { throw new Error("blocked"); } });
  assert.equal(failure.success, false);
  assert.match(failure.message, /Copy failed/);
});

test("admin interactions expose debounce, retry, and accessible controls", () => {
  const table = readFileSync(new URL("../src/components/admin/card-table.tsx", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../src/components/admin/card-details.tsx", import.meta.url), "utf8");
  assert.match(table, /window\.setTimeout/);
  assert.match(table, /setQuery\(queryInput\.trim\(\)\)/);
  assert.match(table, /280/);
  assert.match(table, /setPage\(1\)/);
  assert.match(table, /Try again/);
  assert.match(table, /aria-label=\"Previous page\"/);
  assert.match(table, /aria-label=\"Next page\"/);
  assert.match(detail, /ConfirmDialog/);
  assert.match(detail, /formatAdminTimestamp/);
  assert.match(detail, /Open/);
});

