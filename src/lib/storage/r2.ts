import { getCloudflareContext } from "@opennextjs/cloudflare";

export type MediaKind = "profile" | "cover" | "portfolio" | "business-logo" | "payment-qr" | "resume" | "gallery" | "christmas";

const MEDIA_KINDS: readonly MediaKind[] = ["profile", "cover", "portfolio", "business-logo", "payment-qr", "resume", "gallery", "christmas"];

export class MissingR2BindingError extends Error {
  constructor() {
    super("Cloudflare R2 binding 'MEDIA_BUCKET' is not configured.");
    this.name = "MissingR2BindingError";
  }
}

export function requireMediaBucket(bucket?: any): any {
  if (bucket) return bucket;
  try {
    const context = getCloudflareContext({ async: false });
    if ((context.env as any).MEDIA_BUCKET) return (context.env as any).MEDIA_BUCKET;
  } catch {
    // Expose a stable application error instead of adapter internals.
  }
  throw new MissingR2BindingError();
}

export function getMediaExtension(contentType: string): string | null {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[contentType] ?? null;
}

/** Resume keys carry 32 bytes of entropy so the object name cannot be guessed. */
export function createResumeKey(cardId: string): string {
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const token = Array.from(random, (value) => value.toString(16).padStart(2, "0")).join("");
  return `profiles/${cardId}/resume/${token}.pdf`;
}

export function createMediaKey(cardId: string, kind: MediaKind, extension: string): string {
  return `profiles/${cardId}/${kind}/${crypto.randomUUID()}.${extension}`;
}

export function mediaUrlForKey(storageKey: string): string {
  return `/api/media/${storageKey.split("/").map(encodeURIComponent).join("/")}`;
}

export function parseMediaKey(storageKey: string): { cardId: string; kind: MediaKind } | null {
  const parts = storageKey.split("/");
  if (parts.length !== 4 || parts[0] !== "profiles" || !parts[1] || !(MEDIA_KINDS as readonly string[]).includes(parts[2])) return null;
  if (parts[2] === "resume" ? !/^[a-f0-9]{64}\.pdf$/i.test(parts[3]) : !/^[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(parts[3])) return null;
  if (parts.some((part) => part === "." || part === ".." || part.includes("\\") || part.includes("\u0000"))) return null;
  return { cardId: parts[1], kind: parts[2] as MediaKind };
}

/** Accepts a media URL only when it round-trips to a key this card owns. */
export function parseOwnedProfileMediaUrl(value: string, cardId: string, expectedKind: MediaKind): string | null {
  if (!value.startsWith("/api/media/")) return null;
  try {
    const pathname = new URL(value, "https://media-reference.invalid").pathname;
    const storageKey = pathname.slice("/api/media/".length).split("/").map(decodeURIComponent).join("/");
    const media = parseMediaKey(storageKey);
    if (!media || media.cardId !== cardId || media.kind !== expectedKind || mediaUrlForKey(storageKey) !== value) return null;
    return storageKey;
  } catch {
    return null;
  }
}

export async function putMediaObject(key: string, body: any, contentType: string, bucket?: any): Promise<void> {
  const metadata = { contentType, cacheControl: "public, max-age=31536000, immutable" };
  await requireMediaBucket(bucket).put(key, body, { httpMetadata: metadata });
}

export async function getMediaObject(key: string, bucket?: any): Promise<any | null> {
  return requireMediaBucket(bucket).get(key);
}

export async function deleteMediaObject(key: string, bucket?: any): Promise<void> {
  await requireMediaBucket(bucket).delete(key);
}
