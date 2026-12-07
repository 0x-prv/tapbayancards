export type SecurityHeader = { key: string; value: string };

export type SecurityHeaderOptions = {
  // Next.js development tooling evaluates strings at runtime; production does not.
  development?: boolean;
};

// The app loads no third-party scripts, styles, fonts, or frames. Profile photos
// may come from any https host, so img-src allows https: and blob: previews.
// 'unsafe-inline' in script-src is required by Next.js hydration bootstrapping;
// removing it needs per-request nonces via middleware.
export function buildContentSecurityPolicy(options: SecurityHeaderOptions = {}): string {
  const scriptSources = ["'self'", "'unsafe-inline'", ...(options.development ? ["'unsafe-eval'"] : [])];
  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function getSecurityHeaders(options: SecurityHeaderOptions = {}): SecurityHeader[] {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
}

/** Private or state-changing responses must never be cached by a shared layer. */
export const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache", };

export const PUBLIC_JSON_HEADERS = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache", };

/** Content-addressed media is immutable, so it may be cached indefinitely. */
export const MEDIA_HEADERS = { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", };
