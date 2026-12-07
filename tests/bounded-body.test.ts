import test from "node:test";
import assert from "node:assert/strict";
import { readBoundedBody, readBoundedJson } from "../src/lib/security/bounded-json.ts";

test("bounded request parsing accepts small JSON and rejects oversized bodies before JSON.parse", async () => {
  const accepted = await readBoundedJson(new Request("https://example.test", { method: "POST", body: JSON.stringify({ safe: true }) }), 64);
  assert.deepEqual(accepted, { ok: true, value: { safe: true } });
  const rejected = await readBoundedJson(new Request("https://example.test", { method: "POST", body: "x".repeat(65) }), 64);
  assert.deepEqual(rejected, { ok: false, tooLarge: true });
});

test("multipart upload parsing has a streaming byte cap", async () => {
  const upload = await readBoundedBody(new Request("https://example.test", { method: "POST", body: "image-data" }), 32);
  assert.equal(upload.ok, true);
  const rejected = await readBoundedBody(new Request("https://example.test", { method: "POST", body: "x".repeat(33) }), 32);
  assert.deepEqual(rejected, { ok: false, tooLarge: true });
});
