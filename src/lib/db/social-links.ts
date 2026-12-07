import type { D1Database } from "@cloudflare/workers-types";
import type { SocialLinkRecord } from "../../types/database.ts";
import type { SocialLinkInput } from "../validation/social.ts";
import { requireDatabase, newDatabaseId } from "./client.ts";

type SocialRow = { id: string; profile_id: string; platform: string; url: string; enabled: number; created_at: string; updated_at: string };
const mapSocial = (row: SocialRow): SocialLinkRecord => ({ id: row.id, profileId: row.profile_id, platform: row.platform, url: row.url, enabled: row.enabled === 1, createdAt: row.created_at, updatedAt: row.updated_at });

export async function listSocialLinks(profileId: string, database?: D1Database): Promise<SocialLinkRecord[]> { const rows = await requireDatabase(database).prepare("SELECT * FROM social_links WHERE profile_id = ?1 ORDER BY platform").bind(profileId).all<SocialRow>(); return rows.results.map(mapSocial); }
export function socialStatements(profileId: string, links: SocialLinkInput[], database: D1Database): Array<ReturnType<D1Database["prepare"]>> { return links.map((link) => database.prepare("INSERT INTO social_links (id, profile_id, platform, url, enabled) VALUES (?1, ?2, ?3, ?4, ?5)").bind(newDatabaseId(), profileId, link.platform, link.url, link.enabled ? 1 : 0)); }
