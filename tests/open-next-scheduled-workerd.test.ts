import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import test from "node:test";

test("OpenNext wrapper handles scheduled cleanup with local D1 and R2 bindings", { timeout: 90_000 }, async () => {
  // Each workerd test needs its own port and inspector port: test files run in parallel.
  const port = 8798;
  const inspectorPort = 9238;
  const persistDir = ".wrangler/state/open-next-scheduled-test-v3";
  const config = "tests/workerd/open-next-scheduled.wrangler.jsonc";
  execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "tapbayan-open-next-scheduled-test", "--local", "--persist-to", persistDir, "--config", config], { stdio: "ignore" });
  const worker: ChildProcess = spawn("npx", ["wrangler", "dev", "--config", config, "--local", "--persist-to", persistDir, "--test-scheduled", "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(inspectorPort)], { stdio: "ignore" });
  const endpoint = `http://127.0.0.1:${port}/`;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 70; attempt++) {
      if (worker.exitCode !== null) throw new Error(`OpenNext Wrangler worker exited with ${worker.exitCode}.`);
      try { const response = await fetch(endpoint); if (response.status < 500) { ready = true; break; } } catch { /* Continue while Wrangler starts. */ }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.equal(ready, true, "the generated OpenNext fetch entrypoint should start under workerd");
    const scheduled = await fetch(`${endpoint}cdn-cgi/local/scheduled?format=json`);
    assert.equal(scheduled.status, 200, `scheduled cleanup should run through the OpenNext wrapper: ${await scheduled.text()}`);
  } finally {
    worker.kill("SIGTERM");
  }
});
