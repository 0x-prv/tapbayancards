import type { D1Database } from "@cloudflare/workers-types";
import type { AuditActorType, AuditLogRecord } from "../../types/database.ts";
import { requireDatabase, newDatabaseId } from "./client.ts";

type AuditRow = { id: string; actor_type: AuditActorType; actor_id: string | null; action: string; entity_type: string; entity_id: string | null; metadata_json: string | null; created_at: string };
const mapAudit = (row: AuditRow): AuditLogRecord => ({ id: row.id, actorType: row.actor_type, actorId: row.actor_id, action: row.action, entityType: row.entity_type, entityId: row.entity_id, metadataJson: row.metadata_json, createdAt: row.created_at });

export async function appendAuditLog(input: { actorType: AuditActorType; actorId?: string | null; action: string; entityType: string; entityId?: string | null; metadata?: Record<string, unknown> }, database?: D1Database): Promise<AuditLogRecord> {
  const db = requireDatabase(database); const id = newDatabaseId();
  const metadataJson = input.metadata ? JSON.stringify(input.metadata) : null;
  await db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)").bind(id, input.actorType, input.actorId ?? null, input.action, input.entityType, input.entityId ?? null, metadataJson).run();
  const row = await db.prepare("SELECT * FROM audit_logs WHERE id = ?1").bind(id).first<AuditRow>();
  if (!row) throw new Error("Audit log was written but could not be read back.");
  return mapAudit(row);
}

export async function listAuditLogs(input: { entityType?: string; entityId?: string; limit?: number } = {}, database?: D1Database): Promise<AuditLogRecord[]> {
  const db = requireDatabase(database); const limit = Math.min(Math.max(input.limit ?? 100, 1), 500);
  if (input.entityType && input.entityId) {
    const result = await db.prepare("SELECT * FROM audit_logs WHERE entity_type = ?1 AND entity_id = ?2 ORDER BY created_at DESC LIMIT ?3").bind(input.entityType, input.entityId, limit).all<AuditRow>();
    return result.results.map(mapAudit);
  }
  const result = await db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?1").bind(limit).all<AuditRow>();
  return result.results.map(mapAudit);
}
