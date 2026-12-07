import type { D1Database } from "@cloudflare/workers-types";
import type { AdminRole, AdminSessionRecord, AdminUserRecord } from "../../types/database.ts";
import { requireDatabase, newDatabaseId } from "./client.ts";

type AdminUserRow = { id: string; username?: string | null; email: string; password_hash: string; role: AdminRole; created_at: string; updated_at: string; disabled_at: string | null };
type AdminSessionRow = { id: string; admin_user_id: string; token_hash: string; expires_at: string; created_at: string; revoked_at: string | null };
const mapUser = (row: AdminUserRow): AdminUserRecord => ({ id: row.id, username: row.username ?? null, email: row.email, passwordHash: row.password_hash, role: row.role, createdAt: row.created_at, updatedAt: row.updated_at, disabledAt: row.disabled_at });
const mapSession = (row: AdminSessionRow): AdminSessionRecord => ({ id: row.id, adminUserId: row.admin_user_id, tokenHash: row.token_hash, expiresAt: row.expires_at, createdAt: row.created_at, revokedAt: row.revoked_at });

export async function getAdminByIdentifier(identifier: string, database?: D1Database): Promise<AdminUserRecord | null> {
  const db = requireDatabase(database); const value = identifier.trim();
  const emailRow = await db.prepare("SELECT * FROM admin_users WHERE email = ?1 COLLATE NOCASE AND disabled_at IS NULL").bind(value).first<AdminUserRow>();
  if (emailRow) return mapUser(emailRow);
  try {
    const usernameRow = await db.prepare("SELECT * FROM admin_users WHERE username = ?1 COLLATE NOCASE AND disabled_at IS NULL").bind(value).first<AdminUserRow>();
    return usernameRow ? mapUser(usernameRow) : null;
  } catch (error) {
    if (error instanceof Error && /no column named username|no such column: username/i.test(error.message)) return null;
    throw error;
  }
}

export const getAdminByEmail = getAdminByIdentifier;

export async function getAdminById(id: string, database?: D1Database): Promise<AdminUserRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM admin_users WHERE id = ?1").bind(id).first<AdminUserRow>();
  return row ? mapUser(row) : null;
}

export async function createAdmin(input: { email: string; username?: string | null; passwordHash: string; role?: AdminRole }, database?: D1Database): Promise<AdminUserRecord> {
  const db = requireDatabase(database); const id = newDatabaseId();
  await db.prepare("INSERT INTO admin_users (id, username, email, password_hash, role) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id, input.username?.trim() || null, input.email.trim(), input.passwordHash, input.role ?? "admin").run();
  const row = await db.prepare("SELECT * FROM admin_users WHERE id = ?1").bind(id).first<AdminUserRow>();
  if (!row) throw new Error("Admin user was created but could not be read back.");
  return mapUser(row);
}

export async function createAdminSession(input: { adminUserId: string; tokenHash: string; expiresAt: string }, database?: D1Database): Promise<AdminSessionRecord> {
  const db = requireDatabase(database); const id = newDatabaseId();
  await db.prepare("INSERT INTO admin_sessions (id, admin_user_id, token_hash, expires_at) VALUES (?1, ?2, ?3, ?4)").bind(id, input.adminUserId, input.tokenHash, input.expiresAt).run();
  const row = await db.prepare("SELECT * FROM admin_sessions WHERE id = ?1").bind(id).first<AdminSessionRow>();
  if (!row) throw new Error("Admin session was created but could not be read back.");
  return mapSession(row);
}

export async function getActiveAdminSession(tokenHash: string, database?: D1Database): Promise<AdminSessionRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM admin_sessions WHERE token_hash = ?1 AND revoked_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(tokenHash).first<AdminSessionRow>();
  return row ? mapSession(row) : null;
}

export async function revokeAdminSession(tokenHash: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("UPDATE admin_sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE token_hash = ?1").bind(tokenHash).run();
}
