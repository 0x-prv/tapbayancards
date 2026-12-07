import { newDatabaseId } from "../db/client.ts";
import { hashToken } from "./token-hash.ts";

export const OWNER_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export type OwnerSession = { sessionId: string; cardId: string; expiresAt: string };
export type PreparedOwnerSession = { token: string; tokenHash: string; session: OwnerSession };

export async function prepareOwnerSession(cardId: string): Promise<PreparedOwnerSession> {
  const token = randomToken();
  const tokenHash = await hashToken(token);
  const sessionId = newDatabaseId();
  const expiresAt = new Date(Date.now() + OWNER_SESSION_TTL_SECONDS * 1000).toISOString();
  return { token, tokenHash, session: { sessionId, cardId, expiresAt } };
}
