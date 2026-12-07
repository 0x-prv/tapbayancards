import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { buildAdminInsertStatement, buildAdminPasswordLookupStatement, buildAdminPasswordMigrationStatement, buildAdminPasswordResetStatement, buildWranglerInvocation, resolveWranglerCli } from "../scripts/create-admin.ts";
import { hashPassword } from "../src/lib/auth/passwords.ts";

test("admin bootstrap resolves the local Wrangler JavaScript CLI", () => {
  const cli = resolveWranglerCli();
  assert.ok(existsSync(cli), `expected local Wrangler CLI at ${cli}`);
  assert.match(cli, /wrangler[\\/]bin[\\/]wrangler\.js$/);
});

test("admin bootstrap avoids Windows command shims and shell execution", () => {
  const invocation = buildWranglerInvocation("tapbayan-cards-db", false, "SELECT 1;");
  assert.equal(invocation.command, process.execPath);
  assert.doesNotMatch(invocation.command, /npx(?:\.cmd)?$/i);
  assert.equal(invocation.args[0], resolveWranglerCli());
  assert.deepEqual(invocation.args.slice(1, 5), ["d1", "execute", "tapbayan-cards-db", "--local"]);
  assert.equal(invocation.args.at(-1), "SELECT 1;");
});

test("admin bootstrap targets only canonical required admin_users columns", () => {
  const statement = buildAdminInsertStatement("admin-id", "admin@example.test", "pbkdf2-sha256$100000$hash");
  assert.match(statement, /INSERT INTO admin_users \(id, email, password_hash, role\)/);
  assert.doesNotMatch(statement, /username/);
  assert.doesNotMatch(statement, /admin-password/);
});

test("admin password reset targets an existing active local row without creating one", async () => {
  const passwordHash = await hashPassword("a-valid-test-password");
  const statement = buildAdminPasswordResetStatement("admin@example.test", passwordHash);
  assert.match(statement, /UPDATE admin_users SET password_hash/);
  assert.match(statement, /disabled_at IS NULL/);
  assert.match(statement, /SELECT changes\(\) AS updated_rows/);
  assert.doesNotMatch(statement, /INSERT INTO admin_users/);
  assert.doesNotMatch(statement, /a-valid-test-password/);
});

test("admin password migration is compare-and-swap and never inserts an account", () => {
  const statement = buildAdminPasswordMigrationStatement("admin@example.test", "legacy-hash", "worker-hash");
  assert.match(statement, /password_hash = 'legacy-hash'/);
  assert.match(statement, /disabled_at IS NULL/);
  assert.match(statement, /SELECT changes\(\) AS updated_rows/);
  assert.doesNotMatch(statement, /INSERT INTO admin_users/);
  assert.match(buildAdminPasswordLookupStatement("admin@example.test"), /SELECT password_hash FROM admin_users/);
});

test("password hashing rejects empty and short reset passwords", async () => {
  await assert.rejects(() => hashPassword(""), /at least 12 characters/);
  await assert.rejects(() => hashPassword("too-short"), /at least 12 characters/);
});
