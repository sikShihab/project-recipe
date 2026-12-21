# Project Recipe Architecture

## Architecture goals

- Deliver a responsive, web-first recipe product with a small operational footprint.
- Keep user data private by default and enforce access at both the application and database layers.
- Isolate URL fetching and AI extraction from UI concerns.
- Preserve provenance through import, editing, and publication.
- Keep extraction providers replaceable and make failure recoverable through manual editing.

## Technology decisions

| Area | Decision |
| --- | --- |
| Web application | Next.js App Router, React, TypeScript |
| Hosting | Vercel |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth: Google OAuth and email/password |
| File storage | Supabase Storage |
| Extraction | Application-owned, provider-independent extraction interface |
| Future mobile | Expo/React Native may be evaluated later; not an initial client |

Use the free or lowest suitable tiers initially. Confirm current vendor limits before relying on specific quotas, execution durations, or background-job behavior. Do not make a paid third-party AI provider or separate queue mandatory for the core product.

## Logical components

1. **Web client:** server-rendered and interactive Next.js pages for authentication, recipe editing, public discovery, and explicit publish controls.
2. **Next.js server boundary:** Route Handlers and server-side application services perform input validation, authorization checks, safe import orchestration, and controlled database/storage access.
3. **Supabase Auth:** establishes user identity using Google OAuth or email/password. The application uses the authenticated user context for user-owned operations.
4. **Supabase PostgreSQL:** stores profiles, recipes, recipe children, source attribution/evidence, saved-recipe relationships, and extraction jobs. RLS is enabled on exposed tables.
5. **Supabase Storage:** stores optional recipe media in a private bucket. Access is mediated by authorization checks and short-lived signed URLs or an equivalent controlled delivery path.
6. **Extraction adapters:** acquire permitted source content, parse known recipe structures, optionally use a provider-independent AI adapter for constrained extraction, validate the result, and persist a private draft with provenance.

## Request and trust boundaries

- The browser is untrusted. Validate all submitted data on the server and enforce ownership in database policies.
- The server uses the user-scoped Supabase client for user requests. A privileged service-role key, if required for trusted worker operations, is server-only and must never be exposed to browser code.
- URL fetching runs only on the server in a dedicated import boundary. It uses strict destination, redirect, size, content-type, and timeout controls from `SECURITY.md`.
- The extraction provider receives only the minimum content necessary. Provider-specific credentials and configuration remain server-side.
- Public routes read published recipe fields only. Private drafts, extraction internals, and owner-only metadata are not public API data.
- Storage objects are private by default. Public publication of a recipe does not make every associated upload publicly addressable without an explicit authorized delivery decision.

## Core workflows

### Recipe authoring and publication

The owner creates or edits a recipe through server operations. A recipe begins in `draft` state. Publishing is a separate, authenticated operation that verifies ownership and required publication constraints, then transitions the recipe to `published`. The owner can unpublish it back to `draft`/private. Public queries filter on publication state in the database, not solely in the UI.

### URL extraction

1. The server validates URL syntax and permits only HTTP(S) URLs.
2. The safe-fetch component resolves and validates destination IPs, checks every redirect, and applies request/response limits.
3. Source adapters use permitted page data or approved platform access paths. They do not bypass login or platform controls.
4. Structured recipe data and page evidence are preferred. If necessary and permitted, normalized source content can be passed to the configured AI adapter.
5. The extraction result is schema-validated and cross-checked against source evidence. Missing or unsupported values remain absent.
6. A private recipe draft, source record, field evidence, and extraction outcome are saved. The user reviews and edits before any publication.

If work may exceed the active Vercel execution limit, use a durable job execution mechanism supported by the deployed plan. Do not rely on an in-memory detached promise after returning a response. The initial implementation may use bounded request/response processing when it fits verified limits. Persistent job status is represented in the database either way.

### Public discovery

Anonymous requests can read published recipes only. Supabase RLS and server query constraints both enforce this rule. Private storage and owner-specific fields are excluded from public responses.

## Data flow and consistency

- Recipe content, source links, evidence, and extraction job state are persisted in PostgreSQL.
- A recipe and its structured child rows are created/updated transactionally where practical.
- An extraction job must not be reported as successful until its draft and provenance have been persisted.
- Retries must avoid creating duplicate drafts for the same job; use stable job IDs/idempotency handling.
- Publishing and unpublishing update the recipe’s visibility state atomically.
- Storage references are persisted only after upload succeeds; deleting a recipe must not leave application-visible orphan references.

## Failure handling and observability

- Expected import failures (unsupported source, inaccessible content, invalid recipe data, blocked destination) are represented by stable error codes and a safe user-facing message.
- Provider outages, timeouts, parse errors, and persistence failures are distinguishable in server logs and job status.
- Do not log passwords, OAuth tokens, service keys, full private recipe content, or unnecessary fetched page content.
- Use bounded retries only for transient failures; do not retry permanent policy or validation failures.
- Keep health checks and telemetry lightweight to preserve low-cost operation.

## Architectural constraints

- Do not couple recipes or API contracts to a single AI vendor’s request/response format.
- Do not make a social platform’s undocumented endpoint or unauthorized scraping a core dependency.
- Do not treat generated extraction output as verified user content.
- Do not expose service-role credentials or server-only secrets in client bundles.
- Keep the schema/API compatible with a future mobile client by using stable, documented server contracts.

## Current implementation notes

- The app uses Next.js 16 App Router Route Handlers and server actions, React/TypeScript, Tailwind CSS, and a small set of custom UI primitives. Supabase clients use `@supabase/ssr` and cookie-backed sessions.
- The migration includes profiles, recipes, private notes, ingredients, instructions, collections/items, favorites, import jobs, and source metadata. Publication changes use ownership-checked database functions; recipe content and child rows are saved through a transactional database function.
- Website and video imports currently execute synchronously within Route Handler requests. A PostgreSQL row tracks each attempt; it is not an independently scheduled worker. Imports are limited to 20 jobs per authenticated user per 24 hours. Verify actual hosting execution limits before enabling larger video imports in production; a durable worker/queue remains a future reliability improvement.
- Text extraction uses an OpenAI-compatible provider adapter behind a provider-neutral domain schema. Video extraction uses the Google GenAI SDK and Gemini Interactions API, with interaction storage disabled and temporary Gemini Files cleanup. AI extraction is disabled when required key/model settings are absent. Deterministic JSON-LD parsing and manual recipe entry remain available.
- The supported web fetcher is HTTP(S)-only and pins outbound connections to validated public DNS addresses, validates each redirect, and bounds response bytes and time. Social adapters identify platforms but do not grant access to restricted content.
- Cookbook filters and pagination currently operate over at most 1,000 fetched recipes; public discovery uses database range pagination. This owner-library strategy should be replaced with database-side filtered pagination before large-scale use.
- PWA behavior includes a manifest and an offline fallback page; it does not synchronize recipe data offline.

Live Supabase, OAuth, Storage, and AI behavior require external dashboard configuration and credentials and has not been exercised in this workspace. See `README.md` for setup and known limitations.

## Related documents

See `DATABASE_SCHEMA.md` for entities and RLS, `API_CONTRACTS.md` for server contracts, `AI_EXTRACTION.md` for provider boundaries, and `SECURITY.md` for detailed controls.
