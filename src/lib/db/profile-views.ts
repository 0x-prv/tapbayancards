import type { D1Database } from "@cloudflare/workers-types";
import { requireDatabase } from "./client.ts";

export type ProfileViewStats = { totalViews: number; showProfileViews: boolean };
const MAX_DAILY_DEDUP_KEYS = 10_000;

async function dailyViewKeyHash(cardId: string, networkAddress: string, date: string): Promise<string | null> {
  const secret = process.env.PROFILE_VIEWS_HASH_SECRET?.trim();
  if (!secret || secret.length < 32 || networkAddress.length > 64) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${date}|${cardId}|${networkAddress}`));
  return btoa(String.fromCharCode(...new Uint8Array(signature))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

type ProfileViewStatsRow = { profile_view_count: number; show_profile_views: number };
const PROFILE_VIEW_STATS_SQL = "SELECT p.profile_view_count, p.show_profile_views FROM public_profiles p JOIN nfc_cards c ON c.id = p.card_id WHERE p.card_id = ?1 AND c.status = 'active'";
const toStats = (row: ProfileViewStatsRow | null | undefined): ProfileViewStats | null => row ? { totalViews: row.profile_view_count, showProfileViews: row.show_profile_views === 1 } : null;

export async function getProfileViewStats(cardId: string, database?: D1Database): Promise<ProfileViewStats | null> {
  return toStats(await requireDatabase(database).prepare(PROFILE_VIEW_STATS_SQL).bind(cardId).first<ProfileViewStatsRow>());
}

/** Records one main-profile visit per card/network per UTC day; callers exclude the owner session. */
export async function recordProfileView(cardId: string, options: { networkAddress?: string | null; exclude?: boolean; now?: Date }, database?: D1Database): Promise<ProfileViewStats | null> {
  const db = requireDatabase(database);
  if (!options.exclude && options.networkAddress) {
    try {
      const now = options.now ?? new Date();
      const day = now.toISOString().slice(0, 10);
      const keyHash = await dailyViewKeyHash(cardId, options.networkAddress, day);
      if (keyHash) {
        const expiresAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
        // The stats read rides in the same batch, so counting a view and reading
        // the total cost one D1 round trip instead of two.
        const results = await db.batch<ProfileViewStatsRow>([
          db.prepare("DELETE FROM profile_view_dedup WHERE card_id = ?1 AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')").bind(cardId),
          db.prepare("DELETE FROM profile_view_dedup WHERE card_id = ?1 AND daily_key_hash = (SELECT daily_key_hash FROM profile_view_dedup WHERE card_id = ?1 ORDER BY expires_at, daily_key_hash LIMIT 1) AND (SELECT COUNT(*) FROM profile_view_dedup WHERE card_id = ?1) >= ?3 AND NOT EXISTS (SELECT 1 FROM profile_view_dedup WHERE card_id = ?1 AND daily_key_hash = ?2)").bind(cardId, keyHash, MAX_DAILY_DEDUP_KEYS),
          db.prepare("INSERT OR IGNORE INTO profile_view_dedup (card_id, daily_key_hash, expires_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM profile_view_dedup WHERE card_id = ?1) < ?4 AND EXISTS (SELECT 1 FROM nfc_cards WHERE id = ?1 AND status = 'active')").bind(cardId, keyHash, expiresAt, MAX_DAILY_DEDUP_KEYS),
          db.prepare("UPDATE public_profiles SET profile_view_count = profile_view_count + 1 WHERE card_id = ?1 AND changes() = 1 AND EXISTS (SELECT 1 FROM nfc_cards WHERE id = ?1 AND status = 'active')").bind(cardId),
          db.prepare(PROFILE_VIEW_STATS_SQL).bind(cardId),
        ]);
        const statsRead = results[4];
        if (Array.isArray(statsRead?.results)) return toStats(statsRead.results[0]);
      }
    } catch {
      // Tracking is best-effort. Public profile rendering must succeed when D1 writes fail.
    }
  }
  return getProfileViewStats(cardId, db);
}

export async function setProfileViewVisibility(input: { cardId: string; ownerSessionId: string; visible: boolean }, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database).prepare("UPDATE public_profiles SET show_profile_views = ?1 WHERE card_id = ?2 AND EXISTS (SELECT 1 FROM owner_sessions s JOIN owner_credentials oc ON oc.card_id = s.card_id JOIN nfc_cards c ON c.id = s.card_id WHERE s.id = ?3 AND s.card_id = ?2 AND s.revoked_at IS NULL AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AND oc.claimed_at IS NOT NULL AND c.status = 'active')").bind(input.visible ? 1 : 0, input.cardId, input.ownerSessionId).run();
  return result.meta.changes === 1;
}
