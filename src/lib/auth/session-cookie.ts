export const ADMIN_SESSION_COOKIE = "tapbayan_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;

export function setAdminSessionCookie(response: Response, token: string, requestUrl: string): void {
  const secure = process.env.NODE_ENV === "production" || requestUrl.startsWith("https://");
  response.headers.append("Set-Cookie", `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${ADMIN_SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
}

export function clearAdminSessionCookie(response: Response, requestUrl: string): void {
  const secure = process.env.NODE_ENV === "production" || requestUrl.startsWith("https://");
  response.headers.append("Set-Cookie", `${ADMIN_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
}
