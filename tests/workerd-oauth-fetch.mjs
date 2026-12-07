const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DUMMY_FORM = new URLSearchParams({
  code: "diagnostic-dummy-authorization-code",
  client_id: "diagnostic-dummy-client-id",
  client_secret: "diagnostic-dummy-client-secret",
  redirect_uri: "https://example.invalid/api/auth/google/callback",
  grant_type: "authorization_code",
  code_verifier: "diagnostic-dummy-pkce-verifier",
});

function boundedMessage(error) {
  const message = error instanceof Error ? error.message : "Unknown exception";
  return message.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/https?:\/\/[^\s"'<>]+/gi, "[url]").slice(0, 240);
}

export default {
  async fetch(request) {
    if (new URL(request.url).pathname !== "/") return new Response("Not found", { status: 404 });

    const startedAt = Date.now();
    try {
      // This top-level worker uses the Workerd native global fetch directly. It
      // has no Next.js, OpenNext, application bindings, or production secrets.
      const response = await globalThis.fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: DUMMY_FORM.toString(),
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });

      if (response.status >= 300 && response.status < 400) {
        return Response.json({
          fetchPath: "native Workerd globalThis.fetch",
          connectivity: "https_request_reached_google",
          outcome: "redirect_rejected",
          httpStatus: response.status,
          durationMs: Date.now() - startedAt,
        }, { status: 502, headers: { "Cache-Control": "no-store" } });
      }

      // Google should reject the intentionally invalid grant. Any HTTP response
      // proves the Worker connected to the official token endpoint.
      return Response.json({
        fetchPath: "native Workerd globalThis.fetch",
        connectivity: "https_request_reached_google",
        outcome: "http_response",
        httpStatus: response.status,
        durationMs: Date.now() - startedAt,
        oauthError: response.status >= 400 ? "dummy_request_rejected_as_expected" : "unexpected_success_status",
      }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return Response.json({
        fetchPath: "native Workerd globalThis.fetch",
        connectivity: "not_established",
        outcome: "request_exception",
        durationMs: Date.now() - startedAt,
        exception: {
          name: error instanceof Error && ["TypeError", "Error", "AbortError", "TimeoutError"].includes(error.name) ? error.name : "unknown",
          message: boundedMessage(error),
        },
      }, { status: 502, headers: { "Cache-Control": "no-store" } });
    }
  },
};
