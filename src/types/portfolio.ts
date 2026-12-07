import type { ImageAdjustment } from "./image-adjustment.ts";

export const PORTFOLIO_MAX_PROJECTS = 30;
export const PORTFOLIO_MAX_IMAGES_PER_PROJECT = 8;
export const PORTFOLIO_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export type PortfolioImage = {
  id: string;
  imageUrl?: string;
  alt?: string;
  sortOrder?: number;
  adjustment?: ImageAdjustment;
};

export type PortfolioItem = {
  id: string;
  title: string;
  category?: string;
  description?: string;
  projectDate?: string;
  externalUrl?: string;
  featured?: boolean;
  sortOrder?: number;
  images?: PortfolioImage[];
  // Legacy single-image projects carry the image inline.
  imageUrl?: string;
  alt?: string;
};

export function createDraftPortfolioImageId(): string {
  return `draft-image-${crypto.randomUUID()}`;
}

/** Keeps the first occurrence of each project id. */
export function uniquePortfolioItems<T extends PortfolioItem>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function splitFeaturedPortfolioItems<T extends PortfolioItem>(items: readonly T[]): { featured: T[]; remaining: T[] } {
  const unique = uniquePortfolioItems(items);
  const featured = unique.filter((item) => item.featured);
  const featuredIds = new Set(featured.map((item) => item.id));
  return { featured, remaining: unique.filter((item) => !featuredIds.has(item.id)) };
}

/** Featured projects move to the front; relative order is otherwise preserved. */
export function orderPortfolioItems<T extends PortfolioItem>(items: readonly T[]): T[] {
  return uniquePortfolioItems(items)
    .map((item, index) => ({ item, index }))
    .sort((left, right) => Number(Boolean(right.item.featured)) - Number(Boolean(left.item.featured)) || left.index - right.index)
    .map(({ item }) => item);
}

/** Images in stored order; a legacy inline image becomes a single synthetic entry. */
export function portfolioImages(item: PortfolioItem): PortfolioImage[] {
  if (item.images?.length) return item.images;
  if (item.imageUrl) return [{ id: `${item.id}-primary`, imageUrl: item.imageUrl, alt: item.alt, sortOrder: 0 }];
  return [];
}

export function primaryPortfolioImage(item: PortfolioItem): PortfolioImage | undefined {
  return portfolioImages(item)
    .slice()
    .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0))[0];
}

export function clonePortfolioItem<T extends PortfolioItem>(item: T): T {
  return { ...item, images: item.images?.map((image) => ({ ...image })) };
}
