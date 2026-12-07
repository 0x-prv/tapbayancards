import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { hashPassword } from "../src/lib/auth/passwords.ts";
import { buildAdminPasswordResetStatement, runWrangler } from "./create-admin.ts";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

export async function main(): Promise<void> {
  if (process.env.ADMIN_BOOTSTRAP_REMOTE === "true") throw new Error("Password reset is local-only; remote bootstrap settings are not accepted.");
  const email = required("ADMIN_EMAIL");
  const password = required("ADMIN_NEW_PASSWORD");
  const databaseName = process.env.D1_DATABASE_NAME?.trim() || "tapbayan-cards-db";
  const passwordHash = await hashPassword(password);
  await runWrangler(databaseName, false, buildAdminPasswordResetStatement(email, passwordHash));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Admin password reset failed.");
    process.exitCode = 1;
  });
}
