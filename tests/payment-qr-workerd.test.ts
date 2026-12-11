import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { startWrangler } from "./workerd/start-wrangler.ts";

test("payment QR decoder reads PNG and JPEG in workerd", { timeout: 180_000 }, async () => {
  const { origin, stop } = await startWrangler({
    config: "tests/workerd/wrangler.jsonc", databaseName: "tapbayan-runtime-test", persistDir: ".wrangler/state/payment-qr-runtime-test-v7",
    port: 8797, inspectorPort: 9237, testScheduled: true,
    // The test worker answers 404 to GET /; any answer means it is serving.
    isReady: async (url) => { await fetch(`${url}/`); return true; },
  });
  const endpoint = `${origin}/`;
  try {
    for (const [fileName, mimeType] of [["payment-qr.png", "image/png"], ["payment-qr.jpg", "image/jpeg"]] as const) {
      const bytes = readFileSync(new URL(`./fixtures/${fileName}`, import.meta.url));
      const response = await fetch(endpoint, { method: "POST", body: bytes, headers: { "content-type": mimeType } });
      assert.equal(response.status, 200);
      const body = await response.json() as { readable: boolean; width: number; height: number; outputMimeType: string; outputBytes: number };
      assert.equal(body.readable, true);
      assert.ok(body.width >= 100 && body.height >= 100);
      assert.ok(["image/png", "image/jpeg"].includes(body.outputMimeType));
      assert.ok(body.outputBytes > 0 && body.outputBytes <= 2 * 1024 * 1024);
    }
    const corrupt = await fetch(endpoint, { method: "POST", body: new Uint8Array([1, 2, 3]) });
    assert.equal(corrupt.status, 400);
  } finally {
    stop();
  }
});
