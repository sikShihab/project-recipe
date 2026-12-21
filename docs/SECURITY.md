# Project Recipe Security Requirements

## Security objectives

- Protect private recipes and account data from other users and anonymous
  access.
- Prevent server-side request forgery through URL import.
- Protect authentication sessions, provider credentials, and storage objects.
- Respect source-platform restrictions and avoid treating imported content as
  trusted instructions.
- Minimize data collection, retention, and operating cost.

## Authentication and authorization

- Use Supabase Auth for Google OAuth and email/password. Never store passwords
  in application tables.
- Use secure, HTTP-only, appropriately SameSite cookies and HTTPS-only
  production traffic. Validate OAuth state and callback destinations.
- Enforce owner checks in server operations and RLS. Never trust a
  client-supplied `owner_id`, role, publication status, or object path.
- Enable and test RLS on every Supabase table reachable from clients.
- Recipes default to private. Only the owner can explicitly publish or
  unpublish. Public queries return published rows only.
- Child rows, evidence, jobs, and storage objects inherit authorization from
  their parent recipe/user.
- Keep the Supabase service-role key and all provider credentials server-only.
  Never prefix secrets with client-exposed environment variable conventions or
  include them in logs.

## Secure URL importing and SSRF prevention

URL import is an untrusted server-side fetch feature. Implement all controls
below together; a URL parser or hostname denylist alone is insufficient.

### URL validation

- Accept only `http` and `https`; reject credentials/userinfo, malformed URLs,
  unsupported ports, control characters, and ambiguous encodings.
- Apply an explicit hostname and source policy. Reject localhost names and
  internal/reserved destinations.
- Normalize hostnames safely, including IDNA handling, before policy checks.

### DNS and IP validation

- Resolve all A and AAAA records immediately before each connection.
- Reject loopback, private, link-local, multicast, unspecified, reserved,
  IPv4-mapped IPv6, and cloud metadata/service IP ranges.
- Prevent DNS rebinding: connect only to a validated resolved address while
  preserving correct TLS hostname verification and HTTP Host semantics, or use a
  vetted fetch implementation that guarantees this binding.
- Revalidate each new hostname and resolution after redirects. Do not rely on a
  one-time preflight DNS lookup followed by an independent unrestricted fetch.
- Block access to internal network services and metadata endpoints at both
  application and network/egress layers where available.

### Redirects and response limits

- Disable automatic redirects or process them manually with a small maximum
  redirect count.
- Validate scheme, hostname, DNS answers, and port for every redirect target
  before following it.
- Reject redirect loops, protocol downgrades where not explicitly permitted, and
  redirects to disallowed destinations.
- Apply strict connect/read timeouts, maximum response bytes (including
  decompressed size), maximum content length, and concurrency/rate limits. URL
  imports default to 5 MiB; the server-only `RECIPE_IMPORT_MAX_BYTES` setting
  accepts integer byte values from 64 KiB through 10 MiB, with invalid values
  falling back to 5 MiB. Check declared length before reading and enforce the
  same cap while streaming every redirect response and destination.
- Request identity encoding and reject compressed responses so response-size
  enforcement applies directly to received bytes.
- Stream and stop reading as soon as the byte limit is exceeded; do not buffer
  unbounded responses in memory.
- Accept only expected text/HTML or explicitly supported content types. Reject
  archives, executables, arbitrary binary files, and unsupported media.
- Do not forward user cookies, authorization headers, internal headers, or
  ambient credentials to imported hosts.
- Do not expose detailed blocked-IP or network diagnostics to clients.

## Source access, content safety, and privacy

- Respect terms, platform restrictions, access controls, robots rules where
  applicable, copyright, and privacy obligations.
- Never bypass login walls, anti-bot protections, or technical access controls.
  Unsupported sources must fall back to manual entry.
- Treat all fetched text, markup, metadata, and AI output as untrusted. Escape
  output, sanitize any rich text, and never execute imported scripts or HTML.
- Treat prompt injection within recipe pages, captions, and transcripts as
  content, not system instructions or authorization.
- Fetch and retain only content needed for recipe extraction. Avoid storing full
  pages, transcripts, or media by default.
- Preserve source attribution and minimal evidence while limiting excerpts and
  honoring applicable retention obligations.
- Provide account/recipe deletion behavior and avoid unnecessary retention in
  logs, backups, and provider systems.

## API and application security

- Validate all inputs and outputs with explicit schemas, field limits, and safe
  enum values.
- Apply per-user and per-IP rate limits to authentication-sensitive, extraction,
  search, and upload endpoints.
- Use CSRF defenses appropriate to cookie-authenticated state-changing requests;
  configure CORS narrowly.
- Use parameterized database operations and avoid unsafe SQL construction.
- Prevent mass assignment: allowlist editable fields and handle `status`,
  `owner_id`, and publication transitions separately.
- Return non-enumerating `404` for resources callers cannot access where
  appropriate.
- Use secure headers (including CSP suited to the app),
  `X-Content-Type-Options`, referrer policy, and frame restrictions.
- Keep dependencies and deployment configuration updated; use platform-provided
  secret management.

## Storage security

- Use private buckets and random, non-user-controlled object keys.
- Validate file size, detected MIME type, and allowed image formats; do not
  trust extensions or client MIME headers.
- Authorize upload, read, replace, and delete operations against the recipe
  owner.
- Use short-lived signed URLs or an authenticated delivery route; generate
  public access only after checking publication state and the intended asset.
- Do not permit a user to reference another user's object by changing a path.

## Logging and incident response

- Log security-relevant events (authentication failures, authorization denials,
  blocked imports, rate limits) with request/job identifiers.
- Redact tokens, passwords, secrets, full private recipe bodies, fetched
  content, and sensitive query parameters.
- Keep logs access-controlled and retention bounded. Do not return stack traces
  or infrastructure details to users.
- Document a process to rotate compromised keys, revoke sessions, remove
  malicious content, and notify affected users when required.

## Security verification criteria

- Automated tests verify cross-user access denial for recipes and child
  entities, private-by-default behavior, and explicit publication.
- SSRF tests cover IPv4/IPv6 private and special-use ranges, DNS rebinding,
  unsafe and chained redirects, metadata targets, malformed URLs, and
  oversized/decompressed responses.
- Tests verify that arbitrary headers, credentials, scripts, and unsafe content
  types are rejected.
- Secret scanning is performed on source changes before commit.

## Current implementation and release gaps

- Implemented URL controls include HTTP(S)-only validation, rejection of
  credentials and unsupported ports, special-use IP blocking through
  `ipaddr.js`, validation of all DNS answers, DNS-pinned requests, manual
  redirect validation, HTTPS downgrade rejection, body/content-type/encoding
  limits, and bounded request timing.
- The importer fetches and checks `robots.txt` for each requested page origin
  and redirect destination before requesting that page/path. Rules are cached
  per origin for the request; policy errors fail closed for access-denied and
  server-error responses.
- Import quotas are enforced per authenticated user (20 jobs per 24 hours), not
  by a distributed IP-based limiter. Rate limiting for profile, search, and
  image operations is not implemented.
- Supabase Auth leaked-password protection is currently disabled in the connected
  project. Enable it in Authentication settings before inviting broader users.
- Job creation now enforces the per-user quota atomically in PostgreSQL,
  overwrites client-supplied creation/status fields, prevents
  deletion/backdating, and restricts update columns/transitions. This prevents
  direct PostgREST calls from bypassing the quota by deleting or backdating
  their own job rows.
- Supabase RLS, owner-checked publication/content RPCs, private image and video
  storage, image/video signature validation, and short-lived signed image
  delivery are defined in migrations and app routes. The connected Supabase
  project has been checked for RLS enablement, storage privacy, function grants,
  and policy inventory. A transactional authenticated-role smoke test covered
  recipe creation, publish, and unpublish, with all writes rolled back. Full
  cross-user browser/API RLS and Storage integration tests remain outstanding.
- The app does not use a Supabase service-role key. Keep it unset unless a
  future server-only operation explicitly requires it.
- The AI adapter refuses remote non-HTTPS endpoints and endpoint URLs containing
  embedded credentials or query parameters. The import UI discloses when text
  will be sent to a configured provider.
- State-changing API routes now reject a supplied mismatched `Origin` and
  `Sec-Fetch-Site: cross-site`; JSON handlers require an `application/json` or
  `+json` content type. Next.js server actions retain the framework's origin
  checks. Non-browser callers without origin metadata still rely on
  authenticated sessions and host-only SameSite cookies.
- The app sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
  and a restrictive `Permissions-Policy`; HSTS is sent in production. A
  nonce-based CSP and external-network egress controls remain deployment/release
  hardening tasks. No Project Recipe Vercel project was found linked to the
  repository during this review, so production hosting limits and firewall
  configuration have not been verified.
- Importer's permitted-IP classifier explicitly blocks Azure's `168.63.129.16`
  platform service address in addition to special-use ranges. Reassess known
  metadata/service ranges for the actual hosting network and maintain outbound
  network restrictions where available.
- Robots policy is evaluated for every page request/redirect origin and
  destination path before that page request is made.
- Automated tests currently cover selected parser, address-validation, robots,
  and quantity behaviors; cross-user RLS, OAuth/session, Storage,
  redirect-network, and request-size integration tests remain outstanding.


## Temporary video uploads

- The `recipe-video-imports` bucket must remain private, with authenticated owner-folder policies for select/insert/delete. Never grant anonymous access.
- The application validates the authenticated user's UUID folder, a UUID filename, configured byte limit, supported MIME type, and file signature before analysis.
- Temporary Supabase Storage objects are removed in a `finally` cleanup path. Gemini Files uploads are also deleted in cleanup, and Gemini Interactions use `store: false`.
- The bucket's configured maximum must be at least the application's `RECIPE_VIDEO_MAX_BYTES` value. The current migration caps the bucket at 100 MiB while the app defaults to 50 MiB.
- Video processing is synchronous. Confirm serverless request-duration and memory limits for the chosen deployment before enabling large uploads in production.
- Platform access is permission-bound: YouTube URL analysis depends on Gemini's supported source access; Instagram/Facebook media requires suitable Meta permissions and eligible objects; TikTok URL metadata is not video content. Do not bypass access controls.


## Database function privilege model

- `create_profile_for_new_user()` and `rls_auto_enable()` are trigger/event-trigger helpers. Client execution is revoked; PostgreSQL invokes them through their registered triggers.
- `publish_recipe(uuid)`, `unpublish_recipe(uuid)`, and `save_recipe_content(uuid,jsonb)` are intentionally `SECURITY DEFINER` because authenticated users do not receive direct write grants on the underlying recipe tables. Each function has a fixed `search_path` and checks `auth.uid()` and recipe ownership. Anonymous execution is revoked. Supabase's authenticated-`SECURITY DEFINER` linter warning remains expected for these guarded RPCs; do not remove the warning by granting broad table writes without redesigning and testing the RLS model.
- The connected project currently reports one Auth warning (leaked-password protection disabled) and three expected authenticated RPC warnings. The earlier anonymous-execution, overlapping permissive SELECT policy, and unindexed foreign-key findings were addressed.
- A Gemini API credential was previously committed in the public example environment file. The current file contains a placeholder, but the old credential remains in Git history until it is revoked and history is rewritten. Treat it as compromised until rotation is confirmed.
