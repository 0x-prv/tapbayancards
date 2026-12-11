import { execFileSync, spawn } from "node:child_process";
import { connect } from "node:net";

export type WranglerOptions = {
  config: string;
  databaseName: string;
  persistDir: string;
  // Each workerd test file needs its own port and inspector port: files run in parallel.
  port: number;
  inspectorPort: number;
  /** Returns true once the response shows that this test's own worker is serving. */
  isReady: (origin: string) => Promise<boolean>;
  testScheduled?: boolean;
  startupMs?: number;
};

export type RunningWrangler = { origin: string; stop: () => void };

function portInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port });
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
  });
}

/**
 * Starts `wrangler dev` in its own process group so stop() ends npx, wrangler
 * and workerd together. Killing only npx used to leave workerd serving the
 * port, and the next run then tested that leftover worker instead of its own.
 */
export async function startWrangler(options: WranglerOptions): Promise<RunningWrangler> {
  const { config, databaseName, persistDir, port, inspectorPort } = options;
  if (await portInUse(port)) {
    throw new Error(`Port ${port} is already in use, probably by a wrangler dev left over from an earlier test run. Stop it (for example: pkill -f "wrangler dev"; pkill -f "workerd serve") and run the tests again.`);
  }
  execFileSync("npx", ["wrangler", "d1", "migrations", "apply", databaseName, "--local", "--persist-to", persistDir, "--config", config], { stdio: "ignore" });
  const args = ["wrangler", "dev", "--config", config, "--local", "--persist-to", persistDir, ...(options.testScheduled ? ["--test-scheduled"] : []), "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(inspectorPort)];
  const child = spawn("npx", args, { stdio: "ignore", detached: true });
  const stop = () => {
    if (child.pid === undefined) return;
    try { process.kill(-child.pid, "SIGTERM"); } catch { /* Already stopped. */ }
  };
  const origin = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + (options.startupMs ?? 150_000);
  try {
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new Error(`Wrangler worker exited with ${child.exitCode}.`);
      try { if (await options.isReady(origin)) return { origin, stop }; } catch { /* Continue while Wrangler starts. */ }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`Wrangler worker on port ${port} did not become ready in time.`);
  } catch (error) {
    stop();
    throw error;
  }
}
