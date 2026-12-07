function allowedOrigins(): Set<string> {
  return new Set((process.env.ADMIN_ALLOWED_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean));
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const configured = allowedOrigins();
  if (configured.has(origin)) return true;
  return origin === new URL(request.url).origin;
}

export function safeAdminRedirect(value: unknown): string {
  if (typeof value !== "string") return "/admin";
  // Browsers strip tabs and newlines out of a URL and read a backslash as a
  // path separator, so "/\attacker.example" reaches the network as the
  // protocol-relative "//attacker.example". Normalise both before judging the
  // shape, and return the normalised path so neither form is passed on.
  const path = value.replace(/[\t\n\r]/g, "").replace(/\\/g, "/");
  if (!path.startsWith("/") || path.startsWith("//")) return "/admin";
  return path;
}
