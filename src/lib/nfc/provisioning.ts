import type { ProvisionedCard } from "../../types/database.ts";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function randomCardId(): string {
  return crypto.randomUUID();
}

export function randomCardCode(): string {
  return `TB-${toBase64Url(crypto.getRandomValues(new Uint8Array(9))).slice(0, 12).toUpperCase()}`;
}

export function randomActivationSecret(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashActivationSecret(secret: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))));
}

export function randomPublicSlug(): string {
  return `card-${toBase64Url(crypto.getRandomValues(new Uint8Array(9))).toLowerCase().slice(0, 12)}`;
}

export function getConfiguredAppOrigin(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) throw new Error("NEXT_PUBLIC_SITE_URL is required for NFC provisioning.");
  const origin = new URL(configured);
  if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") throw new Error("NFC provisioning requires an HTTPS application origin in production.");
  origin.pathname = "";
  origin.search = "";
  origin.hash = "";
  return origin;
}

export function buildNfcUrl(origin: URL, cardId: string, secret: string): string {
  return new URL(`/nfc/${encodeURIComponent(cardId)}/${encodeURIComponent(secret)}`, origin).toString();
}

export function buildPublicUrl(origin: URL, slug: string): string {
  return new URL(`/card/${encodeURIComponent(slug)}`, origin).toString();
}

export function buildOwnerRecoveryUrl(origin: URL, token: string): string {
  const url = new URL("/recover", origin);
  url.searchParams.set("token", token);
  return url.toString();
}

export function getNfcUrlSizeBytes(url: string): number {
  return new TextEncoder().encode(url).byteLength;
}

export function isCommonNdefUriSize(url: string): boolean {
  return getNfcUrlSizeBytes(url) <= 255;
}

export function provisioningResponseHasRawUrls(cards: ProvisionedCard[]): boolean {
  return cards.length > 0 && cards.every((item) => item.nfcUrl.length > 0);
}
