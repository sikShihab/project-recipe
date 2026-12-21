# Project Recipe Implementation Plan

This plan describes the intended delivery phases and current implementation state. The user subsequently authorized full application development; application work is underway in the repository.

## Phase 0 — Product and architecture documentation

**Status:** Eight-document baseline created and updated alongside implementation.

Deliverables:

- Product specification, architecture, database schema, API contracts, extraction, security, design system, and implementation plan.
- Cross-document consistency review and `git diff --check`.

Exit criteria:

- All eight requested documents exist.
- Product and architecture decisions are consistent across documents.
- No unresolved contradiction blocks implementation.
- User approves this documentation set.

## Phase 1 — Foundation and authentication

**Status:** Implemented; live integration requires Supabase configuration.

Scope:

- Establish the Next.js App Router, React, and TypeScript project structure.
- Configure the Supabase client boundaries for server and browser use.
- Define environment-variable validation without committing secrets.
- Implement Supabase Auth flows for Google OAuth and email/password.
- Add initial database migrations, profile handling, and RLS policies.
- Establish responsive app shell and accessible shared UI patterns.

Exit criteria:

- Sign-up/sign-in/sign-out and OAuth callback behavior work in a configured environment.
- RLS tests prove users cannot read/write another user's profile or private data.
- No privileged credentials are exposed to client bundles.
- Type checking, linting, and focused unit/integration checks pass.

## Phase 2 — Recipe authoring and private library

**Status:** Core web flows implemented; live database/RLS verification remains outstanding.

Scope:

- Implement recipe, ingredient, step, and source models.
- Add create/edit/delete flows with structured validation and manual entry.
- Add private recipe listing and detail views.
- Implement explicit publish/unpublish transitions and public detail read policy.
- Implement saved recipes if the initial discovery flow requires it.

Exit criteria:

- New recipes are always private.
- Owner CRUD works; cross-user and anonymous private access is denied.
- Publishing requires an explicit owner action; unpublishing restores privacy.
- Public API and UI never leak draft data, evidence, or private storage paths.
- Manual editing and source attribution are usable without extraction.

## Phase 3 — Safe URL import and extraction

**Status:** Bounded synchronous URL/text import and optional AI adapter implemented; asynchronous workers and integrations remain outstanding.

Scope:

- Implement safe URL validation/fetching with DNS/IP binding, redirect checks, bounded size/time, and source policies.
- Add extraction job persistence and stable status/error categories.
- Parse permitted structured recipe data and accessible web content.
- Add the provider-independent AI extraction interface and optional adapter.
- Preserve source records and field evidence; build draft review/edit screens.
- Keep platform adapters within permitted access methods; unsupported links fall back to manual entry.

Exit criteria:

- Unsafe URLs, redirects, IPs, content types, and oversized responses are rejected.
- Extraction errors and partial results are recoverable through manual entry.
- Provider can be disabled or replaced without changing API/schema contracts.
- Automated tests prove no missing recipe facts are invented.
- Jobs cannot report success before draft and provenance persistence.

## Phase 4 — Public discovery and polish

**Status:** Public discovery/detail, metadata, responsive pages, and basic PWA fallback implemented. Large-library cookbook pagination and live deployment hardening remain outstanding.

Scope:

- Add paginated public recipe browsing and basic search/filtering.
- Add public recipe presentation, source attribution, and appropriate public image delivery.
- Improve responsive behavior, accessibility, empty/loading/error states, and user feedback.
- Review operational limits and cost on the intended Vercel and Supabase tiers.

Exit criteria:

- Anonymous discovery returns published recipes only, including counts and search metadata.
- Core journeys pass accessibility and responsive checks.
- Rate limiting, pagination, and resource limits protect low-cost deployment.

## Phase 5 — Release readiness

**Status:** Not complete. Requires external Supabase/OAuth/provider configuration and the outstanding verification listed below.

Scope:

- Verify production environment configuration, migrations, backup/deletion behavior, and incident-response contacts.
- Run security, privacy, compatibility, and performance checks.
- Confirm source/platform access assumptions against current terms and provider capabilities.
- Document support and rollback procedures.

Exit criteria:

- No known high-severity security or privacy issues remain.
- Automated tests and deployment checks pass.
- Production secrets are configured only through approved secret storage.
- Product, privacy, and source attribution behavior are ready for release.

## Testing strategy and criteria

### Unit tests

- URL normalization and allowed scheme/host logic.
- Extraction schema validation and provider error normalization.
- Recipe validation, ordering, and publication transition rules.
- Evidence association and preservation of unknown/null fields.

### Integration tests

- Supabase RLS for anonymous, owner, and non-owner users across recipes, child rows, sources, evidence, saved recipes, and jobs.
- API authentication, authorization, validation, idempotency, and safe error contracts.
- Explicit publish/unpublish and public query filtering.
- Extraction job persistence and retry behavior.

### Security tests

- SSRF: private/reserved IPv4 and IPv6, DNS rebinding, redirects, metadata ranges, malformed URLs, and oversized/decompressed responses.
- Stored/reflected XSS and prompt injection from source content.
- CSRF and session/cookie handling for state-changing requests.
- Storage path tampering and cross-user object access.
- Rate limits and request-body limits.

### Product acceptance tests

- Private-by-default recipe lifecycle and anonymous access boundaries.
- Manual recipe creation and editing when extraction is unavailable.
- Successful, partial, unsupported, blocked, and failed extraction flows.
- Attribution and evidence visible where appropriate and retained through edits.
- No invented ingredients, quantities, units, measurements, timings, or instructions.
- Keyboard, screen-reader, responsive, and zoom usability for core flows.

Run the smallest relevant test set for each change, then the full suite and production build before release. Validate current Supabase/Vercel plan limits rather than treating free-tier quotas as permanent guarantees.

## Verification completed in this repository

- TypeScript check, ESLint, focused Vitest tests, and optimized Next.js production build have passed during implementation.
- Current unit tests cover public URL/IP validation, JSON-LD extraction including missing data, robots exclusions, recipe quantity parsing, and serving scaling.
- Production build and unauthenticated page smoke checks work without external credentials.
- Database migration execution and basic private/public RLS behavior passed against disposable PostgreSQL with minimal Supabase schema stubs. Auth/OAuth, actual Supabase managed Storage behavior, live import, AI provider responses, and deployment have not been verified against external services.

## Later consideration: native mobile

Evaluate Expo/React Native only after the web product and stable API contracts meet their acceptance criteria. Reuse the application API, authentication model, recipe schema, and provider-independent extraction boundary. Do not make native mobile a dependency of the initial release.
