import assert from "node:assert/strict";
import test from "node:test";
import { PNG } from "pngjs";
import { startWrangler } from "./workerd/start-wrangler.ts";

test("Gallery image decode and normalization run inside Cloudflare workerd", { timeout: 180_000 }, async () => {
  const { origin, stop } = await startWrangler({
    config: "tests/workerd/wrangler.jsonc", databaseName: "tapbayan-runtime-test", persistDir: ".wrangler/state/gallery-image-runtime-test-v1",
    port: 8796, inspectorPort: 9236, testScheduled: true,
    // The test worker answers 404 to GET /; any answer means it is serving.
    isReady: async (url) => { await fetch(`${url}/`); return true; },
  });
  const endpoint = `${origin}/gallery`;
  try {
    const source = new PNG({ width: 2200, height: 1400 });
    for (let y = 0; y < source.height; y++) for (let x = 0; x < source.width; x++) {
      const at = (y * source.width + x) * 4;
      source.data[at] = x % 255; source.data[at + 1] = y % 255; source.data[at + 2] = (x + y) % 255; source.data[at + 3] = 255;
    }
    const png = PNG.sync.write(source);
    const pngBytes = new Uint8Array(png.buffer, png.byteOffset, png.byteLength);
    const response = await fetch(endpoint, { method: "POST", body: pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength) as ArrayBuffer, headers: { "content-type": "application/octet-stream" } });
    assert.equal(response.status, 200);
    const body = await response.json() as { readable: boolean; width: number; height: number; outputBytes: number; mimeType: string };
    assert.equal(body.readable, true);
    assert.equal(Math.max(body.width, body.height), 1600);
    assert.ok(body.outputBytes > 0 && body.outputBytes <= 768 * 1024);
    assert.equal(body.mimeType, "image/jpeg");
    assert.equal((await fetch(endpoint, { method: "POST", body: new Uint8Array([1, 2, 3]) })).status, 400);
  } finally { stop(); }
});
