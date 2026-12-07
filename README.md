# Tapbayan Cards

The admin inventory provisions real D1-backed card records, and owner profile/portfolio media uses the configured R2 bucket. Physical NFC writing remains manual through NFC Tools; the website does not write NFC hardware.

Tapbayan Cards is a Next.js digital NFC business-card experience with D1-backed administration, NFC activation, owner sessions/recovery, profile editing, and R2 media integration. The public `/card/demo` page remains a design/demo route; provisioned cards use live D1 profiles.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- Cloudflare Wrangler for Worker/deployment work

## Install and develop

```bash
npm ci
copy .dev.vars.example .dev.vars
npm run dev
```

Open `http://localhost:3000`.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

The existing test files live in `tests/` and run with Node's built-in test runner. Add meaningful assertions as backend behavior is introduced; CI does not manufacture test results.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Required for provisioning | Trusted canonical HTTPS origin used for metadata, public URLs, and NFC activation URLs. Production provisioning rejects non-HTTPS origins. |
| `ADMIN_ALLOWED_ORIGINS` | Optional | Comma-separated additional trusted origins for admin state-changing requests; same-origin requests are always allowed. |

Copy `.dev.vars.example` for local values. Do not commit `.dev.vars`, `.env*`, API keys, DSNs, or Cloudflare credentials.

## Cloudflare setup

The app is prepared for OpenNext on Cloudflare through `@opennextjs/cloudflare`, `open-next.config.ts`, and Wrangler. Before a real deployment, the project owner must:

1. Run `npx wrangler login` with the intended Cloudflare account.
2. Define the production Worker name, compatibility date, routes, and bindings in `wrangler.jsonc`.
3. Create and bind the D1 database and R2 bucket required by future production data/storage work; the checked-in names are configuration placeholders, not provisioned resources. Do not add `database_id` until Cloudflare provides it, and do not point Phase 1–3 mock flows at production data.
4. Review generated output, then run `npx opennextjs-cloudflare build` and `npx wrangler deploy`.

No Cloudflare account identifiers, database IDs, bucket names, or credentials are included here.

### D1 migrations

Apply migrations only to a local database during development:

```bash
npx wrangler d1 migrations apply tapbayan-cards-db --local
```

The migration set is forward-only. Recovery is by restoring a known-good D1 backup/export or applying a new corrective migration; previously applied files must not be rewritten. Remote migration application is intentionally excluded from Phase 4A.

### NFC provisioning workflow

An authenticated administrator provisions 1–10 unclaimed records from `/admin/cards/new`. The raw NFC URL is returned only during that authorized response; it is not persisted in browser storage and cannot be reconstructed from D1. Copy or export it immediately, then in NFC Tools choose **Write → Add a record → URL/URI** and write that HTTPS URL to the physical tag. The public profile URL is separate and remains stable across profile edits. URL byte length is shown so tag capacity can be checked; NFC tag memory is not assumed.

The activation entry route is `/nfc/{cardId}/{secret}`. An unclaimed card presents an explicit one-time claim form. After a successful claim, the server creates a separate hashed owner session and NFC taps redirect to the public profile; NFC possession is not a permanent editing credential. Revoked cards remain in D1 and cannot proceed.

### Owner access and recovery

Owner sessions are HttpOnly, SameSite=Lax cookies backed by hashed D1 tokens. They expire after 30 days, can be invalidated by logout, and stop working when the card is revoked. The persistent owner claim remains in D1 independently of browser sessions. An administrator can issue a 15-minute, single-use recovery link for an active, claimed card; the owner explicitly claims access through that link, which consumes it and creates an additional owner session for the existing card without replacing credentials or revoking other sessions. Recovery links are stored only as hashes and protected by same-origin checks and D1-backed rate limits. Owner email recovery is not enabled because no verified email delivery provider is configured. Profile mutations require the owner session, same-origin requests, server-side validation, and the assigned card ID.

### Admin bootstrap

There is no default administrator and no public registration route. After applying migrations to the intended database, bootstrap the first administrator from environment-only credentials:

```bash
set ADMIN_EMAIL=admin@example.com
set ADMIN_PASSWORD=use-a-unique-password-of-at-least-12-characters
npm run bootstrap:admin
```

The bootstrap creates an email-login administrator using only the required canonical columns, so it remains compatible with databases from before the optional username migration. Username login remains supported when migration `0005_admin_auth.sql` has been applied and a username is provisioned separately. The script defaults to the local D1 database. A remote bootstrap requires both `ADMIN_BOOTSTRAP_REMOTE=true` and `ADMIN_BOOTSTRAP_CONFIRM=YES`; credentials are never written to source or returned by the API.

To reset an existing local administrator password without creating an account, use a new password of at least 12 characters:

```powershell
$env:ADMIN_EMAIL = "admin@tapbayan.com"
$env:ADMIN_NEW_PASSWORD = "use-a-new-password-of-at-least-12-characters"
npm run reset:admin-password
```

The reset command always uses the local D1 database and rejects remote bootstrap settings.

Admin sessions expire after 8 hours. Login throttling is D1-backed at five failures per identifier/IP key within 15 minutes, followed by a 15-minute block. No rate-limit binding or in-memory process state is required.

## Error tracking and observability

Error tracking is intentionally not activated yet because it requires a business-owned account and a verified Cloudflare runtime integration. The Cloudflare-compatible baseline is Workers Logs/Issues with source maps and structured `console.error` output. Cloudflare also supports exporting Worker telemetry through OpenTelemetry to a provider such as Sentry.

Manual setup required before activation:

- Enable Worker observability in the production Wrangler configuration.
- Choose Cloudflare Workers Logs/Issues or create a Sentry project with an approved retention and privacy decision.
- Add the provider DSN or OTLP endpoint through the host secret/configuration store; never commit it. If browser-side Sentry is selected later, add its public DSN through the appropriate `NEXT_PUBLIC_*` variable and validate the Next/OpenNext edge build.
- Enable source-map generation/upload in deployment, with provider credentials stored as GitHub/Cloudflare secrets.

This records the required configuration without inventing credentials or claiming production error capture is live.

## Legal pages

`/privacy` and `/terms` are draft pages linked from the home footer. They contain explicit review placeholders and must be approved by the business/legal owner before publication.
