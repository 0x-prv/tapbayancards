import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import test from "node:test";
import { PNG } from "pngjs";

test("Gallery image decode and normalization run inside Cloudflare workerd", { timeout: 90_000 }, async () => {
  // Each workerd test needs its own port and inspector port: test files run in parallel.
  const port = 8796;
  const inspectorPort = 9236;
  const persistDir = ".wrangler/state/gallery-image-runtime-test-v1";
  execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "tapbayan-runtime-test", "--local", "--persist-to", persistDir, "--config", "tests/workerd/wrangler.jsonc"], { stdio: "ignore" });
  const worker: ChildProcess = spawn("npx", ["wrangler", "dev", "--config", "tests/workerd/wrangler.jsonc", "--local", "--persist-to", persistDir, "--test-scheduled", "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(inspectorPort)], { stdio: "ignore" });
  const endpoint = `http://127.0.0.1:${port}/gallery`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 70; attempt++) {
      if (worker.exitCode !== null) throw new Error(`Wrangler worker exited with ${worker.exitCode}.`);
      try { await fetch(`http://127.0.0.1:${port}/`); ready = true; break; } catch { await new Promise((resolve) => setTimeout(resolve, 500)); }
    }
    assert.equal(ready, true, "Wrangler worker should start under workerd");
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
  } finally { worker.kill("SIGTERM"); }
});
