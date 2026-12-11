export type SecurityHeader = { key: string; value: string };

// The app loads no third-party scripts, styles, fonts, or frames. Profile photos
// may come from any https host, so img-src allows https: and blob: previews.
// 'unsafe-inline' in script-src is required by Next.js hydration bootstrapping;
// removing it needs per-request nonces via middleware.
// The owner editor's HEIC/HEIF fallback (heic2any) starts a Web Worker from a
// blob: URL, and its decoder builds functions with new Function inside that
// worker. Blob workers inherit this policy, so worker-src allows blob: and
// script-src keeps 'unsafe-eval'; without them HEIC uploads fail in browsers
// that cannot decode HEIC natively. The editor and public pages share one
// document across client-side navigations, so this cannot be scoped by route.
// 'unsafe-eval' also covers Next.js development tooling, so dev needs no variant.
export function buildContentSecurityPolicy(): string {
  const scriptSources = ["'self'", "'unsafe-inline'", "'unsafe-eval'"];
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function getSecurityHeaders(): SecurityHeader[] {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy() },
    { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}

/**
 * Adds the site-wide security headers to a response from the OpenNext worker.
 * A header a route already set (for example a stricter Referrer-Policy) is kept.
 * Static files in .open-next/assets never reach the worker; public/_headers
 * gives them the same headers.
 */
export function applySecurityHeaders(response: Response): Response {
  // Protocol upgrades cannot be re-wrapped, and this app serves none.
  if (response.status === 101 || (response as Response & { webSocket?: unknown }).webSocket) return response;
  const secured = new Response(response.body, response);
  for (const { key, value } of getSecurityHeaders()) {
    if (!secured.headers.has(key)) secured.headers.set(key, value);
  }
  return secured;
}

/** Private or state-changing responses must never be cached by a shared layer. */
export const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache", };

export const PUBLIC_JSON_HEADERS = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache", };

/** Content-addressed media is immutable, so it may be cached indefinitely. */
export const MEDIA_HEADERS = { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", };
