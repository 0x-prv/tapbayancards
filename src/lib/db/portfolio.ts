import type { D1Database } from "@cloudflare/workers-types";
import type { PortfolioImageRecord, PortfolioProjectImageRecord, PortfolioProjectRecord } from "../../types/database.ts";
import type { ImageAdjustment } from "../../types/image-adjustment.ts";
import { requireDatabase, newDatabaseId } from "./client.ts";
import { DEFAULT_IMAGE_ADJUSTMENT, parseImageAdjustmentJson } from "@/types/image-adjustment";

const mapPortfolio = (row: any): PortfolioImageRecord => ({ id: row.id, profileId: row.profile_id, storageKey: row.storage_key, imageUrl: row.image_url, title: row.title, altText: row.alt_text, sortOrder: row.sort_order, adjustment: parseImageAdjustmentJson(row.adjustment_json), createdAt: row.created_at, updatedAt: row.updated_at, });

const mapProjectImage = (row: any): PortfolioProjectImageRecord => ({ id: row.id, projectId: row.project_id, storageKey: row.storage_key, imageUrl: row.image_url, altText: row.alt_text, sortOrder: row.sort_order, adjustment: parseImageAdjustmentJson(row.adjustment_json), createdAt: row.created_at, updatedAt: row.updated_at, });

const mapProject = (row: any, images: PortfolioProjectImageRecord[] = []): PortfolioProjectRecord => ({ id: row.id, profileId: row.profile_id, title: row.title, category: row.category, description: row.description, projectDate: row.project_date, externalUrl: row.external_url, featured: row.featured === 1, sortOrder: row.sort_order, createdAt: row.created_at, updatedAt: row.updated_at, images, });

const projectSelect =
  "SELECT id, profile_id, title, category, description, project_date, external_url, featured, sort_order, created_at, updated_at FROM portfolio_projects";
const imageSelect =
  "SELECT id, project_id, storage_key, image_url, alt_text, sort_order, adjustment_json, created_at, updated_at FROM portfolio_project_images";

export type PortfolioProjectInput = {
  title: string;
  category: string;
  description: string;
  projectDate: string | null;
  externalUrl: string | null;
  featured: boolean;
  sortOrder: number;
};

export type PortfolioProjectImageInput = {
  storageKey: string;
  imageUrl?: string | null;
  altText: string;
  sortOrder: number;
  adjustment?: ImageAdjustment;
};

export async function hasPortfolioProjects(profileId: string, database?: D1Database): Promise<boolean> {
  const row = await requireDatabase(database)
    .prepare("SELECT 1 AS found FROM portfolio_projects WHERE profile_id = ?1 AND length(trim(title)) > 0 LIMIT 1")
    .bind(profileId)
    .first<{ found: number }>();
  return Boolean(row);
}

export async function listPortfolioProjects(profileId: string, database?: D1Database): Promise<PortfolioProjectRecord[]> {
  const db = requireDatabase(database);
  const [projects, images] = await Promise.all([
    db.prepare(`${projectSelect} WHERE profile_id = ?1 ORDER BY sort_order, created_at`).bind(profileId).all<any>(),
    db
      .prepare(`${imageSelect} WHERE project_id IN (SELECT id FROM portfolio_projects WHERE profile_id = ?1) ORDER BY sort_order, created_at`)
      .bind(profileId)
      .all<any>(),
  ]);
  const grouped = new Map<string, PortfolioProjectImageRecord[]>();
  for (const image of images.results) {
    grouped.set(image.project_id, [...(grouped.get(image.project_id) ?? []), mapProjectImage(image)]);
  }
  return projects.results.map((project: any) => mapProject(project, grouped.get(project.id) ?? []));
}

export async function getPortfolioProjectById(id: string, database?: D1Database): Promise<PortfolioProjectRecord | null> {
  const db = requireDatabase(database);
  const row = await db.prepare(`${projectSelect} WHERE id = ?1`).bind(id).first<any>();
  if (!row) return null;
  const images = await db.prepare(`${imageSelect} WHERE project_id = ?1 ORDER BY sort_order, created_at`).bind(id).all<any>();
  return mapProject(row, images.results.map(mapProjectImage));
}

export async function createPortfolioProject(profileId: string, input: PortfolioProjectInput, database?: D1Database): Promise<PortfolioProjectRecord> {
  const db = requireDatabase(database);
  const id = newDatabaseId();
  await db
    .prepare("INSERT INTO portfolio_projects (id, profile_id, title, category, description, project_date, external_url, featured, sort_order) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)")
    .bind(id, profileId, input.title, input.category, input.description, input.projectDate, input.externalUrl, input.featured ? 1 : 0, input.sortOrder)
    .run();
  const project = await getPortfolioProjectById(id, db);
  if (!project) throw new Error("Portfolio project was created but could not be read back.");
  return project;
}

export async function updatePortfolioProject(id: string, input: PortfolioProjectInput, database?: D1Database): Promise<PortfolioProjectRecord | null> {
  const db = requireDatabase(database);
  const result = await db
    .prepare("UPDATE portfolio_projects SET title = ?1, category = ?2, description = ?3, project_date = ?4, external_url = ?5, featured = ?6, sort_order = ?7, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?8")
    .bind(input.title, input.category, input.description, input.projectDate, input.externalUrl, input.featured ? 1 : 0, input.sortOrder, id)
    .run();
  if (result.meta.changes !== 1) return null;
  return getPortfolioProjectById(id, db);
}

export async function deletePortfolioProject(id: string, database?: D1Database): Promise<PortfolioProjectRecord | null> {
  const db = requireDatabase(database);
  const existing = await getPortfolioProjectById(id, db);
  if (!existing) return null;
  await db.prepare("DELETE FROM portfolio_projects WHERE id = ?1").bind(id).run();
  return existing;
}

export async function countPortfolioProjects(profileId: string, database?: D1Database): Promise<number> {
  const row = await requireDatabase(database)
    .prepare("SELECT COUNT(*) AS count FROM portfolio_projects WHERE profile_id = ?1")
    .bind(profileId)
    .first<{ count: number }>();
  return Number(row?.count ?? 0);
}

export async function registerStagedPortfolioMedia(cardId: string, storageKey: string, database?: D1Database): Promise<void> {
  const db = requireDatabase(database);
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind) VALUES (?1, ?2, 'portfolio')").bind(storageKey, cardId),
    db.prepare("INSERT INTO staged_portfolio_media (storage_key, card_id) VALUES (?1, ?2)").bind(storageKey, cardId),
  ]);
}

export async function registerStagedPaymentMedia(cardId: string, storageKey: string, database?: D1Database): Promise<void> {
  const db = requireDatabase(database);
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO staged_media (storage_key, card_id, media_kind) VALUES (?1, ?2, 'payment-qr')").bind(storageKey, cardId),
    db.prepare("INSERT INTO staged_payment_media (storage_key, card_id) VALUES (?1, ?2)").bind(storageKey, cardId),
  ]);
}

export async function removeStagedPaymentMedia(storageKey: string, cardId: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("DELETE FROM staged_payment_media WHERE storage_key = ?1 AND card_id = ?2").bind(storageKey, cardId).run();
}

export async function hasStagedPaymentMedia(storageKey: string, cardId: string, database?: D1Database): Promise<boolean> {
  return Boolean(
    await requireDatabase(database)
      .prepare("SELECT 1 AS found FROM staged_payment_media WHERE storage_key = ?1 AND card_id = ?2")
      .bind(storageKey, cardId)
      .first<{ found: number }>(),
  );
}

export async function listStaleStagedPaymentMedia(cardId: string, olderThan: string, database?: D1Database): Promise<string[]> {
  const rows = await requireDatabase(database)
    .prepare("SELECT storage_key FROM staged_payment_media WHERE card_id = ?1 AND created_at < ?2")
    .bind(cardId, olderThan)
    .all<{ storage_key: string }>();
  return rows.results.map((row) => row.storage_key);
}

export async function removeStagedPortfolioMedia(storageKey: string, cardId: string, database?: D1Database): Promise<void> {
  await requireDatabase(database).prepare("DELETE FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?2").bind(storageKey, cardId).run();
}

export async function hasStagedPortfolioMedia(storageKey: string, cardId: string, database?: D1Database): Promise<boolean> {
  const row = await requireDatabase(database)
    .prepare("SELECT 1 AS found FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?2")
    .bind(storageKey, cardId)
    .first<{ found: number }>();
  return Boolean(row);
}

/** Removes staged media only while it is still staged and unreferenced by any portfolio table. */
export async function removeUncommittedStagedPortfolioMedia(storageKey: string, cardId: string, database?: D1Database): Promise<boolean> {
  const result = await requireDatabase(database)
    .prepare("DELETE FROM staged_portfolio_media WHERE storage_key = ?1 AND card_id = ?2 AND NOT EXISTS (SELECT 1 FROM portfolio_project_images WHERE storage_key = ?1) AND NOT EXISTS (SELECT 1 FROM portfolio_images WHERE storage_key = ?1)")
    .bind(storageKey, cardId)
    .run();
  return result.meta.changes === 1;
}

export async function listStaleStagedPortfolioMedia(cardId: string, olderThan: string, database?: D1Database): Promise<string[]> {
  const rows = await requireDatabase(database)
    .prepare("SELECT storage_key FROM staged_portfolio_media WHERE card_id = ?1 AND created_at < ?2")
    .bind(cardId, olderThan)
    .all<{ storage_key: string }>();
  return rows.results.map((row) => row.storage_key);
}

export async function createPortfolioProjectImage(projectId: string, input: PortfolioProjectImageInput, database?: D1Database): Promise<PortfolioProjectImageRecord> {
  const db = requireDatabase(database);
  const id = newDatabaseId();
  await db
    .prepare("INSERT INTO portfolio_project_images (id, project_id, storage_key, image_url, alt_text, sort_order, adjustment_json) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
    .bind(id, projectId, input.storageKey, input.imageUrl ?? null, input.altText, input.sortOrder, JSON.stringify(input.adjustment ?? DEFAULT_IMAGE_ADJUSTMENT))
    .run();
  const image = await getPortfolioProjectImageById(id, db);
  if (!image) throw new Error("Portfolio image was created but could not be read back.");
  return image;
}

export async function updatePortfolioProjectImage(id: string, input: PortfolioProjectImageInput, database?: D1Database): Promise<PortfolioProjectImageRecord | null> {
  const db = requireDatabase(database);
  const result = await db
    .prepare("UPDATE portfolio_project_images SET storage_key = ?1, image_url = ?2, alt_text = ?3, sort_order = ?4, adjustment_json = ?5, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?6")
    .bind(input.storageKey, input.imageUrl ?? null, input.altText, input.sortOrder, JSON.stringify(input.adjustment ?? DEFAULT_IMAGE_ADJUSTMENT), id)
    .run();
  if (result.meta.changes !== 1) return null;
  return getPortfolioProjectImageById(id, db);
}

export async function updatePortfolioProjectImageAdjustments(
  projectId: string,
  adjustments: Array<{ imageId: string; adjustment: ImageAdjustment }>,
  database?: D1Database,
): Promise<void> {
  if (!adjustments.length) return;
  const db = requireDatabase(database);
  const results = await db.batch(
    adjustments.map(({ imageId, adjustment }) =>
      db
        .prepare("UPDATE portfolio_project_images SET adjustment_json = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?2 AND project_id = ?3")
        .bind(JSON.stringify(adjustment), imageId, projectId),
    ),
  );
  if (results.some((result) => result.meta.changes !== 1)) throw new Error("A portfolio image could not be adjusted.");
}

export async function getPortfolioProjectImageById(id: string, database?: D1Database): Promise<PortfolioProjectImageRecord | null> {
  const row = await requireDatabase(database).prepare(`${imageSelect} WHERE id = ?1`).bind(id).first<any>();
  return row ? mapProjectImage(row) : null;
}

export async function getPortfolioProjectImageByStorageKey(storageKey: string, database?: D1Database): Promise<PortfolioProjectImageRecord | null> {
  const row = await requireDatabase(database).prepare(`${imageSelect} WHERE storage_key = ?1`).bind(storageKey).first<any>();
  return row ? mapProjectImage(row) : null;
}

export async function countPortfolioProjectImages(projectId: string, database?: D1Database): Promise<number> {
  const row = await requireDatabase(database)
    .prepare("SELECT COUNT(*) AS count FROM portfolio_project_images WHERE project_id = ?1")
    .bind(projectId)
    .first<{ count: number }>();
  return Number(row?.count ?? 0);
}

export async function deletePortfolioProjectImage(id: string, database?: D1Database): Promise<PortfolioProjectImageRecord | null> {
  const db = requireDatabase(database);
  const existing = await getPortfolioProjectImageById(id, db);
  if (!existing) return null;
  await db.prepare("DELETE FROM portfolio_project_images WHERE id = ?1").bind(id).run();
  return existing;
}

// Legacy image repository functions remain for compatibility with pre-Stage C callers.
export async function listPortfolioImages(profileId: string, database?: D1Database): Promise<PortfolioImageRecord[]> {
  const result = await requireDatabase(database)
    .prepare("SELECT * FROM portfolio_images WHERE profile_id = ?1 ORDER BY sort_order, created_at")
    .bind(profileId)
    .all<any>();
  return result.results.map(mapPortfolio);
}

export async function createPortfolioImage(
  profileId: string,
  input: { storageKey: string; imageUrl?: string | null; title: string; altText: string; sortOrder: number },
  database?: D1Database,
): Promise<PortfolioImageRecord> {
  const db = requireDatabase(database);
  const id = newDatabaseId();
  await db
    .prepare("INSERT INTO portfolio_images (id, profile_id, storage_key, image_url, title, alt_text, sort_order) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
    .bind(id, profileId, input.storageKey, input.imageUrl ?? null, input.title, input.altText, input.sortOrder)
    .run();
  const row = await db.prepare("SELECT * FROM portfolio_images WHERE id = ?1").bind(id).first<any>();
  if (!row) throw new Error("Portfolio image was created but could not be read back.");
  return mapPortfolio(row);
}

export async function getPortfolioImageById(id: string, database?: D1Database): Promise<PortfolioImageRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM portfolio_images WHERE id = ?1").bind(id).first<any>();
  return row ? mapPortfolio(row) : null;
}

export async function getPortfolioImageByStorageKey(storageKey: string, database?: D1Database): Promise<PortfolioImageRecord | null> {
  const row = await requireDatabase(database).prepare("SELECT * FROM portfolio_images WHERE storage_key = ?1").bind(storageKey).first<any>();
  return row ? mapPortfolio(row) : null;
}

export async function deletePortfolioImage(id: string, database?: D1Database): Promise<PortfolioImageRecord | null> {
  const db = requireDatabase(database);
  const existing = await getPortfolioImageById(id, db);
  if (!existing) return null;
  await db.prepare("DELETE FROM portfolio_images WHERE id = ?1").bind(id).run();
  return existing;
}
