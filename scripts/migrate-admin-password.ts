import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { verifyLegacyPassword } from "../src/lib/auth/legacy-passwords.ts";
import { hashPassword } from "../src/lib/auth/passwords.ts";
import {
  buildAdminPasswordLookupStatement,
  buildAdminPasswordMigrationStatement,
  runWrangler,
  runWranglerJson,
} from "./create-admin.ts";

type D1QueryResult = { results?: Array<{ password_hash?: unknown }> };

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function extractPasswordHash(payload: unknown): string {
  if (!Array.isArray(payload) || payload.length !== 1) throw new Error("Expected one active administrator row; no update performed.");
  const result = payload[0] as D1QueryResult;
  const passwordHash = result.results?.[0]?.password_hash;
  if (typeof passwordHash !== "string" || result.results?.length !== 1) throw new Error("Active administrator was not found; no update performed.");
  return passwordHash;
}

export async function main(): Promise<void> {
  if (process.env.ADMIN_MIGRATION_REMOTE !== "true") throw new Error("Password migration is remote-only and requires ADMIN_MIGRATION_REMOTE=true.");
  if (process.env.ADMIN_MIGRATION_CONFIRM !== "YES") throw new Error("Remote password migration requires ADMIN_MIGRATION_CONFIRM=YES.");

  const email = required("ADMIN_EMAIL");
  const password = required("ADMIN_PASSWORD");
  const databaseName = process.env.D1_DATABASE_NAME?.trim() || "tapbayan-cards-db";
  const lookup = await runWranglerJson<D1QueryResult[]>(databaseName, true, buildAdminPasswordLookupStatement(email));
  const legacyHash = extractPasswordHash(lookup);

  if (!verifyLegacyPassword(password, legacyHash)) throw new Error("The supplied password did not match the existing legacy hash; no update performed.");

  const migratedHash = await hashPassword(password);
  await runWrangler(databaseName, true, buildAdminPasswordMigrationStatement(email, legacyHash, migratedHash));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Admin password migration failed.");
    process.exitCode = 1;
  });
}
