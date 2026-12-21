# Project Recipe API Contracts

The web application exposes Next.js Route Handlers under `/api`. Supabase Auth sessions are carried in server-managed cookies. User writes use the authenticated Supabase client and remain subject to database RLS. Request payloads are validated with Zod or explicit bounds.

## Conventions and current behavior

- IDs are UUIDs; timestamps are ISO 8601 strings.
- JSON request bodies are used except image uploads (`multipart/form-data`).
- Error bodies generally use `{ "error": { "message": "Safe user-facing message" } }`; some validation/import routes also return a stable `code`.
- State-changing API routes reject a mismatched `Origin` or `Sec-Fetch-Site: cross-site`; JSON requests require a JSON content type. Authenticated requests from non-browser clients may omit origin metadata.
- Private or missing resources should be indistinguishable to non-owners and return `404`.
- The implemented API is the current web-client contract. Several routes remain implementation-specific rather than a versioned external mobile API.

## Authentication

Supabase Auth server actions implement email/password registration and login, Google OAuth initiation, sign-out, password reset, and password update. The callback is `GET /auth/callback`; it exchanges the Supabase code for a session and validates the `next` path before redirecting. Google credentials must be configured in Supabase; email/password continues to work independently.

## Recipes

### `GET /api/recipes`

Public recipe discovery. Optional query parameters: `q`, `limit` (bounded to 1–60), and `offset` (bounded). It returns published recipes only as `{ items, nextCursor }`; `nextCursor` is currently a numeric offset string, not an opaque cursor.

### `POST /api/recipes`

Authenticated manual recipe creation. Validates the recipe input schema and requires a title for manually authored recipes. Creates a private draft; optional source attribution is stored separately. Returns `201 { recipe: { id } }`.

### `GET /api/me/recipes`

Authenticated owner-only list of the caller's recipes, currently capped at 1,000 records and ordered by most recently updated. This endpoint does not yet support cursor pagination.

### `GET /api/recipes/{id}`

Owner may read a private or public recipe. Anonymous users and other users can read only published recipes. The public projection omits private notes and import evidence.

### `PATCH /api/recipes/{id}`

Authenticated owner only. Replaces editable recipe content, ingredients, instructions, and private notes. It does not publish or change visibility. Returns the recipe ID.

### `DELETE /api/recipes/{id}`

Authenticated owner only. Deletes the recipe; child rows cascade. Associated image cleanup is attempted after database deletion. Returns `204` on success.

### `POST /api/recipes/{id}/publish` and `DELETE /api/recipes/{id}/publish`

Authenticated owner only. `POST` explicitly publishes (requires a non-empty title); `DELETE` makes the recipe private. Both use restricted database functions rather than direct client updates to publication fields.

### `POST /api/recipes/{id}/favorite` and `DELETE /api/recipes/{id}/favorite`

Authenticated user adds/removes a recipe favorite. A user can favorite their own recipe or a published recipe. This is separate from recipe ownership.

## Collections and saved recipes

- `GET /api/collections`: list the caller's collections.
- `POST /api/collections`: create a collection (`name`, optional `description`).
- `PATCH /api/collections/{id}`: rename/update an owned collection.
- `DELETE /api/collections/{id}`: delete an owned collection.
- `POST /api/collections/{id}/recipes`: add an owned or published recipe to an owned collection.
- `DELETE /api/collections/{id}/recipes`: remove the recipe specified by `recipeId` from an owned collection.
- `GET /api/me/saved-recipes`: list recipes favorited by the caller, omitting recipes no longer visible.

## Import

### `POST /api/import`

Requires authentication. Request: `{ "url": "https://..." }`. Request size is bounded; only HTTP(S) links on supported ports are accepted. The handler creates a job row, performs bounded synchronous fetch/extraction, persists a private recipe draft and source metadata, then updates the job with status/evidence. Returns `201 { recipeId, status }`. There is no separate job polling/retry endpoint or durable worker yet.

Per-user import quota: 20 URL/text import jobs in a rolling 24-hour window. Unsafe URLs, inaccessible/restricted sources, provider outages, or persistence failures return safe error messages. Import errors do not expose DNS/IP internals.

### `POST /api/import/text`

Requires authentication. Request: `{ "text": "...", "title": null, "sourceUrl": null }`; text is limited to 20,000 characters and the overall body is bounded. An optional source URL is validated, and pasted content is retained in owner-only private notes so the owner can review it. AI extraction is optional; without a configured provider, the handler creates a partial editable draft. Returns `201 { recipeId, status }` when the job and draft are recorded.

## Images

- `POST /api/recipes/{id}/image`: authenticated owner uploads a JPEG, PNG, or WebP up to 5 MiB. The server verifies file signatures and generates the object path.
- `GET /api/recipes/{id}/image`: issues a short-lived signed URL only when the requester owns the recipe or it is published. Responses are private and non-cacheable.

## Profile

- `GET /api/profile`: returns the caller's profile.
- `PATCH /api/profile`: updates permitted profile fields only; the user ID is derived from the session.

## Contract invariants and known limitations

- Recipes remain private until the owner uses the explicit publish operation; imported recipes are never auto-published.
- Public list/detail responses are filtered by `visibility = published` and omit owner-only notes/evidence.
- Recipe updates and child replacement verify ownership in the server and database function; RLS independently checks table access.
- The API does not expose import job polling, retry, cancellation, or background queue contracts yet.
- User-facing error responses are intentionally generic; responses are not yet normalized to one versioned error schema across all routes.
- Integration tests for authentication, RLS boundaries, publication, and Storage require a configured Supabase project and remain outstanding.
