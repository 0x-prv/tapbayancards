import type { D1Database } from "@cloudflare/workers-types";
import { hashActivationSecret, randomActivationSecret } from "../nfc/provisioning.ts";
import { profileFieldsSchema, type ProfileFieldsInput } from "../validation/profile.ts";
import type { SocialLinkInput } from "../validation/social.ts";
import { requireDatabase, newDatabaseId } from "./client.ts";
import { prepareOwnerSession } from "../auth/owner-session-token.ts";

export class ClaimRejectedError extends Error {}
export class ClaimConflictError extends Error {}

type ClaimCardRow = { id: string; status: "active" | "unclaimed" | "revoked"; public_slug: string | null };

export async function claimCard(input: { cardId: string; secret: string; profile: ProfileFieldsInput; socialLinks: SocialLinkInput[] }, database?: D1Database) {
  const db = requireDatabase(database);
  // Match the activation secret in SQL rather than reading the stored hash out
  // and comparing it here, so the hash never leaves the database.
  const secretHash = await hashActivationSecret(input.secret);
  const card = await db.prepare("SELECT id, status, public_slug FROM nfc_cards WHERE id = ?1 AND status = 'unclaimed' AND activation_secret_hash = ?2").bind(input.cardId, secretHash).first<ClaimCardRow>();
  if (!card || !card.public_slug) throw new ClaimRejectedError("This card is not available for activation.");
  const credentialHash = await hashActivationSecret(randomActivationSecret());
  const ownerCredentialId = newDatabaseId();
  const profileId = newDatabaseId();
  const profile = profileFieldsSchema.parse(input.profile);
  // The owner session is prepared in memory and written inside the same batch as
  // the credential, so a card that activates always hands back exactly one
  // working session and a losing concurrent attempt writes nothing at all.
  const prepared = await prepareOwnerSession(input.cardId);
  const socialLinks = input.socialLinks.map((link) => ({ id: newDatabaseId(), profileId, platform: link.platform, url: link.url, enabled: link.enabled }));
  const statements = [
    db.prepare("INSERT INTO owner_credentials (id, card_id, credential_hash, claimed_at) SELECT ?1, ?2, ?3, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE EXISTS (SELECT 1 FROM nfc_cards WHERE id = ?2 AND status = 'unclaimed' AND activation_secret_hash = ?4)").bind(ownerCredentialId, input.cardId, credentialHash, secretHash),
    db.prepare("INSERT INTO public_profiles (id, card_id, slug, name, title, business, bio, phone, email, industry_id, profile_image_url, cta_label, cta_url, profile_photo_shape, profile_photo_soft_fade, profile_image_adjustment_json) SELECT ?1, ?2, public_slug, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?14, ?15, ?16 FROM nfc_cards WHERE id = ?2 AND status = 'unclaimed' AND activation_secret_hash = ?13").bind(profileId, input.cardId, profile.name, profile.title, profile.business, profile.bio, profile.contact.phone, profile.contact.email, profile.industry, profile.profileImageUrl ?? null, profile.cta?.label ?? null, profile.cta?.url ?? null, secretHash, profile.profilePhotoShape, profile.profilePhotoSoftFade ? 1 : 0, JSON.stringify(profile.profileImageAdjustment)),
    ...socialLinks.map((link) => db.prepare("INSERT INTO social_links (id, profile_id, platform, url, enabled) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM owner_credentials WHERE id = ?6 AND card_id = ?7 AND claimed_at IS NOT NULL)").bind(link.id, profileId, link.platform, link.url, link.enabled ? 1 : 0, ownerCredentialId, input.cardId)),
    db.prepare("UPDATE nfc_cards SET status = 'active', claimed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?1 AND status = 'unclaimed' AND activation_secret_hash = ?2").bind(input.cardId, secretHash),
    db.prepare("INSERT INTO owner_sessions (id, card_id, token_hash, expires_at) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM nfc_cards WHERE id = ?2 AND status = 'active' AND activation_secret_hash = ?5) AND EXISTS (SELECT 1 FROM owner_credentials WHERE id = ?6 AND card_id = ?2 AND claimed_at IS NOT NULL)").bind(prepared.session.sessionId, input.cardId, prepared.tokenHash, prepared.session.expiresAt, secretHash, ownerCredentialId),
    db.prepare("INSERT INTO audit_logs (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json) VALUES (?1, 'owner', ?2, 'card_claimed', 'nfc_card', ?2, ?3)").bind(newDatabaseId(), input.cardId, JSON.stringify({ profileId })),
  ];
  const credentialIndex = 0;
  const sessionIndex = statements.length - 2;
  let results: Array<{ meta?: { changes?: number } }>;
  try {
    results = await db.batch(statements) as unknown as Array<{ meta?: { changes?: number } }>;
  } catch {
    throw new ClaimConflictError("This card was already activated. If you are the owner, use the owner access already issued.");
  }
  // Every statement is guarded on the card still being unclaimed, so a second
  // concurrent submission changes no rows instead of failing. Read the row
  // counts rather than assuming the batch succeeded.
  const wrote = (index: number) => Number(results[index]?.meta?.changes ?? 0) > 0;
  if (!wrote(credentialIndex) || !wrote(sessionIndex)) throw new ClaimConflictError("This card was already activated. If you are the owner, use the owner access already issued.");
  const committed = await db.prepare("SELECT c.status, oc.claimed_at FROM nfc_cards c LEFT JOIN owner_credentials oc ON oc.card_id = c.id AND oc.id = ?2 WHERE c.id = ?1").bind(input.cardId, ownerCredentialId).first<{ status: string; claimed_at: string | null }>();
  if (committed?.status !== "active" || !committed.claimed_at) throw new ClaimConflictError("This card could not be activated.");
  return { session: { token: prepared.token, session: prepared.session }, profile: { id: profileId, cardId: input.cardId, slug: card.public_slug, ...profile }, socialLinks };
}
