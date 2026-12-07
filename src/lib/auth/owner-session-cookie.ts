import { OWNER_SESSION_TTL_SECONDS } from "./owner-session-token.ts";

export const OWNER_SESSION_COOKIE = "tapbayan_owner_session";

function shouldUseSecureCookie(requestUrl: string): boolean {
  try {
    const url = new URL(requestUrl);
    if (url.protocol === "https:") return true;
    if (url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) return false;
  } catch {
    // Keep the production default below when a malformed request URL is supplied.
  }
  return process.env.NODE_ENV === "production";
}

export function setOwnerSessionCookie(response: Response, token: string, requestUrl: string): void {
  const secure = shouldUseSecureCookie(requestUrl);
  response.headers.append("Set-Cookie", `${OWNER_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${OWNER_SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
}

export function clearOwnerSessionCookie(response: Response, requestUrl: string): void {
  const secure = shouldUseSecureCookie(requestUrl);
  response.headers.append("Set-Cookie", `${OWNER_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
}
