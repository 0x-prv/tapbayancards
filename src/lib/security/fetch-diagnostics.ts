export type SanitizedFetchException = {
  name: "TypeError" | "Error" | "AbortError" | "TimeoutError" | "unknown";
  classification: "dns_failure" | "tls_failure" | "timeout" | "aborted" | "connection_failure" | "fetch_wrapper_or_runtime" | "unknown_exception";
  message?: string;
  cause?: SanitizedFetchException;
};

function safeMessage(value: unknown): string | undefined {
  if (!(value instanceof Error) || !value.message) return undefined;
  const message = value.message
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
    .replace(/\b(code|client_id|client_secret|redirect_uri|code_verifier|authorization|token)=?[^\s&]*/gi, "$1=[redacted]")
    .replace(/\s+/g, " ")
    .trim();
  return message.slice(0, 240);
}

function safeName(value: unknown): SanitizedFetchException["name"] {
  if (value instanceof Error) {
    if (value.name === "AbortError" || value.name === "TimeoutError") return value.name;
    if (value.name === "TypeError") return "TypeError";
    if (value.name === "Error") return "Error";
  }
  return "unknown";
}

function safeClassification(value: unknown): SanitizedFetchException["classification"] {
  const message = value instanceof Error ? value.message.toLowerCase() : "";
  if (/\b(enotfound|eai_again|name or service not known|dns|resolve host|hostname.*not found)\b/.test(message)) return "dns_failure";
  if (/\b(certificate|tls|ssl|cert\. authority|handshake)\b/.test(message)) return "tls_failure";
  if (/\b(timeout|timed out|etimedout)\b/.test(message)) return "timeout";
  if (/\b(abort|aborted)\b/.test(message)) return "aborted";
  if (/\b(econnrefused|econnreset|socket|network|connect|fetch failed)\b/.test(message)) return "connection_failure";
  if (value instanceof TypeError) return "fetch_wrapper_or_runtime";
  return "unknown_exception";
}

/** Exposes only allowlisted exception metadata; provider URLs and runtime messages are omitted. */
export function sanitizeFetchException(value: unknown, depth = 0): SanitizedFetchException {
  const diagnostic: SanitizedFetchException = { name: safeName(value), classification: safeClassification(value), ...(safeMessage(value) ? { message: safeMessage(value) } : {}), };
  if (depth < 2 && value instanceof Error && value.cause !== undefined) {
    diagnostic.cause = sanitizeFetchException(value.cause, depth + 1);
  }
  return diagnostic;
}
