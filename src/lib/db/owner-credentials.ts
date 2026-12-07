import type { D1Database } from "@cloudflare/workers-types";
import type { OwnerCredentialRecord } from "../../types/database.ts";
import { requireDatabase, newDatabaseId } from "./client.ts";

type OwnerRow = { id: string; card_id: string; credential_hash: string; claim_token_hash: string | null; claim_expires_at: string | null; claimed_at: string | null; created_at: string; updated_at: string };
const mapOwner = (row: OwnerRow): OwnerCredentialRecord => ({ id: row.id, cardId: row.card_id, credentialHash: row.credential_hash, claimTokenHash: row.claim_token_hash, claimExpiresAt: row.claim_expires_at, claimedAt: row.claimed_at, createdAt: row.created_at, updatedAt: row.updated_at });

export async function getOwnerCredentialsByCardId(cardId: string, database?: D1Database): Promise<OwnerCredentialRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM owner_credentials WHERE card_id = ?1").bind(cardId).first<OwnerRow>();
  return row ? mapOwner(row) : null;
}

export async function getOwnerCredentialsByClaimTokenHash(claimTokenHash: string, database?: D1Database): Promise<OwnerCredentialRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM owner_credentials WHERE claim_token_hash = ?1 AND claimed_at IS NULL AND (claim_expires_at IS NULL OR claim_expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))").bind(claimTokenHash).first<OwnerRow>();
  return row ? mapOwner(row) : null;
}

export async function createOwnerCredentials(input: { cardId: string; credentialHash: string; claimTokenHash?: string | null; claimExpiresAt?: string | null }, database?: D1Database): Promise<OwnerCredentialRecord> {
  const db = requireDatabase(database); const id = newDatabaseId();
  await db.prepare("INSERT INTO owner_credentials (id, card_id, credential_hash, claim_token_hash, claim_expires_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(id, input.cardId, input.credentialHash, input.claimTokenHash ?? null, input.claimExpiresAt ?? null).run();
  const record = await getOwnerCredentialsByCardId(input.cardId, db);
  if (!record) throw new Error("Owner credentials were created but could not be read back.");
  return record;
}

export async function markOwnerClaimed(cardId: string, database?: D1Database): Promise<OwnerCredentialRecord | null> {
  const db = requireDatabase(database);
  await db.prepare("UPDATE owner_credentials SET claimed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), claim_token_hash = NULL, claim_expires_at = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE card_id = ?1 AND claimed_at IS NULL").bind(cardId).run();
  return getOwnerCredentialsByCardId(cardId, db);
}
