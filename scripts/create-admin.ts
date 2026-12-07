import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/lib/auth/passwords.ts";

const require = createRequire(import.meta.url);

function sql(value: string | null): string {
  return value === null ? "NULL" : `'${value.replaceAll("'", "''")}'`;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required. No default administrator credentials are provided.`);
  return value;
}

export function resolveWranglerCli(): string {
  const packageJsonPath = require.resolve("wrangler/package.json");
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as { bin?: string | Record<string, string> };
  const bin = typeof packageJson.bin === "string" ? packageJson.bin : packageJson.bin?.wrangler;
  if (!bin) throw new Error("The local Wrangler CLI could not be resolved.");
  return resolve(dirname(packageJsonPath), bin);
}

export function buildWranglerInvocation(databaseName: string, remote: boolean, statement: string): { command: string; args: string[] } {
  return {
    command: process.execPath,
    args: [resolveWranglerCli(), "d1", "execute", databaseName, remote ? "--remote" : "--local", "--command", statement],
  };
}

export function buildAdminInsertStatement(id: string, email: string, passwordHash: string): string {
  return `INSERT INTO admin_users (id, email, password_hash, role) VALUES (${sql(id)}, ${sql(email)}, ${sql(passwordHash)}, 'admin');`;
}

export function buildAdminPasswordResetStatement(email: string, passwordHash: string): string {
  return `UPDATE admin_users SET password_hash = ${sql(passwordHash)}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE email = ${sql(email)} COLLATE NOCASE AND disabled_at IS NULL; SELECT changes() AS updated_rows;`;
}

export function buildAdminPasswordLookupStatement(email: string): string {
  return `SELECT password_hash FROM admin_users WHERE email = ${sql(email)} COLLATE NOCASE AND disabled_at IS NULL LIMIT 1;`;
}

export function buildAdminPasswordMigrationStatement(email: string, legacyHash: string, passwordHash: string): string {
  return `UPDATE admin_users SET password_hash = ${sql(passwordHash)}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE email = ${sql(email)} COLLATE NOCASE AND disabled_at IS NULL AND password_hash = ${sql(legacyHash)}; SELECT changes() AS updated_rows;`;
}

export function runWrangler(databaseName: string, remote: boolean, statement: string): Promise<void> {
  const invocation = buildWranglerInvocation(databaseName, remote, statement);
  return new Promise<void>((resolvePromise, reject) => {
    const child = spawn(invocation.command, invocation.args, {
      stdio: "inherit",
      env: process.env,
      windowsHide: true,
      shell: false,
    });
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolvePromise() : reject(new Error(`Wrangler exited with code ${code ?? "unknown"}.`)));
  });
}

export function runWranglerJson<T>(databaseName: string, remote: boolean, statement: string): Promise<T> {
  const invocation = buildWranglerInvocation(databaseName, remote, statement);
  const child = spawn(invocation.command, [...invocation.args, "--json"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
    windowsHide: true,
    shell: false,
  });

  let stdout = "";
  let stderr = "";
  child.stdout?.setEncoding("utf8");
  child.stderr?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string) => { stdout += chunk; });
  child.stderr?.on("data", (chunk: string) => { stderr += chunk; });

  return new Promise<T>((resolvePromise, reject) => {
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`Wrangler query failed with code ${code ?? "unknown"}. ${stderr.trim()}`.trim()));
        return;
      }
      try {
        resolvePromise(JSON.parse(stdout) as T);
      } catch {
        reject(new Error("Wrangler returned invalid JSON."));
      }
    });
  });
}

export async function main(): Promise<void> {
  const email = required("ADMIN_EMAIL");
  const password = required("ADMIN_PASSWORD");
  const databaseName = process.env.D1_DATABASE_NAME?.trim() || "tapbayan-cards-db";
  const remote = process.env.ADMIN_BOOTSTRAP_REMOTE === "true";
  if (remote && process.env.ADMIN_BOOTSTRAP_CONFIRM !== "YES") throw new Error("Remote bootstrap requires ADMIN_BOOTSTRAP_CONFIRM=YES.");

  const passwordHash = await hashPassword(password);
  const statement = buildAdminInsertStatement(crypto.randomUUID(), email, passwordHash);
  await runWrangler(databaseName, remote, statement);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Admin bootstrap failed.");
    process.exitCode = 1;
  });
}
