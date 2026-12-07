# Isolated Google token connectivity probe

This local test Worker is independent of Next.js, OpenNext, the application `wrangler.jsonc`, and all application bindings. It sends fixed dummy authorization-code fields to Google's official `https://oauth2.googleapis.com/token` endpoint. Google should reject the dummy grant with an HTTP error; receiving any HTTP response means outbound connectivity succeeded. It is not an application API endpoint.

## Run locally

From the repository root:

```sh
npx wrangler dev --config tests/workerd-oauth-fetch.jsonc --ip 127.0.0.1 --port 8791
```

In another terminal:

```sh
curl --fail-with-body http://127.0.0.1:8791/
```

An `http_response` with `connectivity: "https_request_reached_google"` and the expected dummy OAuth error status (normally 400) confirms native Worker fetch reached Google. A `request_exception` includes bounded diagnostics for local investigation.

This probe validates only its local Workerd fetch path. It does not require a deployed diagnostic Worker or application diagnostic route.
