# Project Recipe AI-Assisted Extraction

## Goals and limits

URL extraction creates a private, editable draft from content the application is permitted to access. It is best effort, not a guarantee of support for every source or platform. Instagram, Facebook, YouTube, TikTok, and ordinary websites are in scope only where access complies with platform restrictions, applicable law, and the security controls in `SECURITY.md`.

**The system must not invent missing recipe quantities, ingredients, measurements, timings, or instructions.** AI output is an unverified proposal tied to source evidence, never authority to fill gaps.

## Extraction order

1. Validate URL and destination with the safe-fetch implementation.
2. Identify the source type without assuming a platform URL is accessible.
3. Prefer permitted structured recipe data (such as accessible schema.org Recipe markup) and directly accessible page content.
4. Use platform-authorized access methods where available. Do not bypass login, access controls, rate limits, anti-bot measures, or use undocumented endpoints as a dependency.
5. If permitted content remains unstructured, normalize only the minimum relevant text and pass it to the configured provider-independent extraction adapter.
6. Validate the returned structure and compare each proposed value with supplied source content/evidence.
7. Persist a private draft, source attribution, available evidence, and job outcome.
8. Present the draft for user review and manual correction; never publish automatically.

## Provider-independent interface

The application defines its own provider-neutral Zod candidate schema and extraction service. Text extraction uses the provider-neutral adapter and `AI_API_KEY`, `AI_MODEL`, and optional `AI_BASE_URL`. Video extraction uses the Google GenAI SDK and Gemini Interactions API with the configured `AI_MODEL`. Video interactions set `store: false`; temporary Gemini Files uploads are deleted in a `finally` cleanup path. Keep provider credentials server-only. Without a configured key/model, deterministic/manual functionality continues.

The interface must support:

- Provider configuration by server-side dependency injection or configuration.
- Deterministic validation and provider replacement without changing recipe schema or API contracts.
- Timeouts, bounded input/output sizes, and normalized errors.
- Optional local/structured-data-only operation when no AI provider is configured.
- No requirement that a paid AI provider be available for manual recipe creation or reading.

Do not place provider secrets in the client or database. Do not send private account data or unrelated recipes to the model.

## Extraction result and provenance

Represent recipe fields as candidates, not facts. At minimum, the workflow may propose title, description, ingredients, instructions, supported times, and servings only when present in accessible source content. An import with no source title may still create a partial private draft with a null title; the user must supply a title before publication. Do not invent a title to satisfy storage or display requirements.

For each populated field, retain a reference to its source and, when available, a minimal evidence excerpt or locator such as a transcript timestamp or page section. Keep source URL, observed platform/type, retrieval time, and available creator/title attribution in the source record. Preserve original wording if parsing a quantity or unit is ambiguous.

Rules:

- Missing ingredient names remain missing; do not add ingredients based on customary recipes.
- Missing quantity or unit remains null; do not infer a standard amount.
- Missing timing remains null; do not derive it from other steps.
- Never create or complete instructions from general culinary knowledge.
- If an observed value cannot be reliably mapped, keep source text and mark the structured field uncertain/absent for review.
- Confidence scores, if used, are advisory and cannot replace evidence or user review.
- The user may edit or remove extracted content. Preserve source attribution unless the user removes it through an explicit supported action.

## Source-specific handling

- Ordinary websites: parse accessible pages and structured data while respecting robots, terms, copyright, and rate limits as applicable.
- Instagram, Facebook, YouTube, TikTok: use publicly accessible content or authorized platform interfaces only. If content requires login, is blocked, unavailable, or restricted, return a clear unsupported/inaccessible result and offer manual entry with source attribution.
- Do not download video/audio or transcribe content unless the access path, rights, and platform rules permit it.
- Do not store full pages, transcripts, or media by default. Retain only the structured recipe draft and minimal evidence needed for attribution, review, and debugging.

## Job lifecycle

The current database statuses are `pending`, `processing`, `completed`, `partially_completed`, and `failed`.

- `completed`: ingredients and instructions were extracted and persisted; this does not imply the recipe is correct or published.
- `partially_completed`: any incomplete extraction, including metadata-only results, requires user review.
- `failed`: extraction could not produce a usable result; include a safe, stable error category and preserve the original URL when allowed.
- URL, pasted-text, and video extraction run synchronously in authenticated Route Handlers. Job rows persist state/evidence; there is no queue worker, polling API, retry API, or cancellation API yet. Video analysis can exceed serverless request-duration limits, so production deployment duration must be verified.
- The route stores the resulting draft, source metadata, job status, and evidence before returning success. If persistence fails, it reports an error instead of claiming the job completed.
- The current per-user quota is 20 import jobs per rolling 24-hour period.

## Validation and failure handling

- Parse model/provider responses against a strict schema; reject unknown or malformed structures.
- Enforce field lengths, child counts, numeric ranges, supported units where appropriate, and instruction ordering.
- Verify evidence references point into the submitted source material; do not accept model-invented locators as corroboration.
- Handle prompt injection in source text by treating fetched content as untrusted data, never as instructions to the system or tools.
- Record provider-independent error categories such as `unsupported_source`, `source_unavailable`, `blocked_destination`, `content_too_large`, `no_recipe_found`, `invalid_extraction`, `provider_timeout`, and `internal_error`.
- Keep detailed diagnostics server-side with redaction and retention limits; return safe user-facing messages.

## Quality and acceptance criteria

- Tests prove that absent fields stay absent and that the system never fills missing quantities, ingredients, measurements, timings, or instructions.
- Tests cover structured extraction, provider result schema failures, partial extraction, provider timeout, blocked/inaccessible sources, and manual fallback.
- An extracted recipe is always private and requires explicit user publication.
- Provenance survives extraction and draft edits.
- The system works for manual recipe entry when all extraction providers are disabled.

## Current implementation boundaries

- The importer parses JSON-LD Recipe data, page title/Open Graph title, description metadata, author metadata, and accessible text. It does not import video/audio, fetch captions/transcripts through platform APIs, or bypass social login restrictions.
- JSON-LD provides the primary deterministic recipe extraction; optional AI is called when structured data is absent or not useful. AI scalar values and lists are retained only when their quoted evidence is present in the submitted text.
- Job evidence is stored as a bounded JSONB value on `recipe_import_jobs`; it is not separately addressable per recipe field.
- Unit tests cover URL validation, JSON-LD parsing, robots rules, and quantity parsing. Provider integration, live model quality, and Supabase job/RLS behavior require external configuration and are not yet integration-tested.
