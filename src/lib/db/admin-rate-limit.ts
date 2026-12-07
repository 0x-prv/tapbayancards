import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase } from "./client.ts";

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_BLOCK_MINUTES = 15;

type AttemptRow = { blocked_until: string | null };

export async function isLoginBlocked(keyHash: string, database?: D1Database): Promise<boolean> {
  const row = await requireDatabase(database).prepare("SELECT blocked_until FROM admin_login_attempts WHERE key_hash = ?1 AND blocked_until > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(keyHash).first<AttemptRow>();
  return Boolean(row?.blocked_until);
}

export async function recordLoginFailure(keyHash: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("INSERT INTO admin_login_attempts (key_hash, failures) VALUES (?1, 1) ON CONFLICT(key_hash) DO UPDATE SET failures = CASE WHEN first_attempt_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes') THEN 1 ELSE failures + 1 END, first_attempt_at = CASE WHEN first_attempt_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes') THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE first_attempt_at END, blocked_until = CASE WHEN first_attempt_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-15 minutes') AND failures + 1 >= ?2 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+15 minutes') ELSE blocked_until END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(keyHash, LOGIN_MAX_FAILURES).run();
}

export async function clearLoginFailures(keyHash: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("DELETE FROM admin_login_attempts WHERE key_hash = ?1").bind(keyHash).run();
}

// Account-wide lockout: counts failures for one identifier across every IP address.
// Successful logins do not reset this counter, so interleaving correct logins
// cannot be used to keep the attempt budget open.
export const IDENTIFIER_LOCK_MAX_FAILURES = 10;
export const IDENTIFIER_LOCK_WINDOW_MINUTES = 60;
export const IDENTIFIER_LOCK_DURATION_MINUTES = 60;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function identifierLockoutKey(identifier: string): Promise<string> {
  const normalized = identifier.trim().toLowerCase();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`admin-identifier|${normalized}`));
  return toBase64Url(new Uint8Array(digest));
}

export async function isIdentifierLocked(identifierHash: string, database?: D1Database): Promise<boolean> {
  const row = await requireDatabase(database).prepare("SELECT 1 AS locked FROM admin_identifier_lockouts WHERE identifier_hash = ?1 AND locked_until > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(identifierHash).first<{ locked: number }>();
  return Boolean(row);
}

export async function recordIdentifierFailure(identifierHash: string, database?: D1Database): Promise<void> {
  const windowOffset = `-${IDENTIFIER_LOCK_WINDOW_MINUTES} minutes`;
  const lockFor = `+${IDENTIFIER_LOCK_DURATION_MINUTES} minutes`;
  // SQLite evaluates every SET expression against the pre-update row, so the
  // window and lock checks below see the values from before this failure.
  await requireDatabase(database).prepare(`INSERT INTO admin_identifier_lockouts (identifier_hash, failures) VALUES (?1, 1) ON CONFLICT(identifier_hash) DO UPDATE SET failures = CASE WHEN window_started_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '${windowOffset}') THEN 1 ELSE failures + 1 END, window_started_at = CASE WHEN window_started_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '${windowOffset}') THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE window_started_at END, locked_until = CASE WHEN window_started_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '${windowOffset}') AND failures + 1 >= ?2 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '${lockFor}') ELSE locked_until END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`)
    .bind(identifierHash, IDENTIFIER_LOCK_MAX_FAILURES).run();
}

// Super-admin override: clears the lock and the failure count for one identifier.
export async function unlockIdentifier(identifier: string, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database).prepare("DELETE FROM admin_identifier_lockouts WHERE identifier_hash = ?1").bind(await identifierLockoutKey(identifier)).run();
  return (result.meta?.changes ?? 0) > 0;
}
