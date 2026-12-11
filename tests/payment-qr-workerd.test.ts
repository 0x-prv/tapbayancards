import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

test("payment QR decoder reads PNG and JPEG in workerd", { timeout: 90_000 }, async () => {
  // Each workerd test needs its own port and inspector port: test files run in parallel.
  const port = 8797;
  const inspectorPort = 9237;
  const persistDir = ".wrangler/state/payment-qr-runtime-test-v7";
  execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "tapbayan-runtime-test", "--local", "--persist-to", persistDir, "--config", "tests/workerd/wrangler.jsonc"], { stdio: "ignore" });
  const worker: ChildProcess = spawn("npx", ["wrangler", "dev", "--config", "tests/workerd/wrangler.jsonc", "--local", "--persist-to", persistDir, "--test-scheduled", "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(inspectorPort)], { stdio: "ignore" });
  const endpoint = `http://127.0.0.1:${port}/`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 70; attempt++) {
      if (worker.exitCode !== null) throw new Error(`Wrangler worker exited with ${worker.exitCode}.`);
      try { await fetch(endpoint); ready = true; break; } catch { await new Promise((resolve) => setTimeout(resolve, 500)); }
    }
    assert.equal(ready, true, "Wrangler worker should start under workerd");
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
    worker.kill("SIGTERM");
  }
});
