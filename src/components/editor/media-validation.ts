export const SUPPORTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const COVER_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const PORTFOLIO_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export function isSupportedImageType(type: string): boolean {
  return SUPPORTED_IMAGE_TYPES.includes(type as (typeof SUPPORTED_IMAGE_TYPES)[number]);
}

export function isWithinImageLimit(size: number, maxBytes: number): boolean {
  return size > 0 && size <= maxBytes;
}
