# Project Recipe

Project Recipe is a web-first personal cookbook for saving, editing, organizing, cooking, and explicitly sharing recipes. Recipes remain private unless their owner publishes them. Imported content retains its source, and missing recipe facts stay missing rather than being guessed.

## What is implemented

- Responsive Next.js App Router application with editorial cookbook styling and a PWA manifest/offline fallback.
- Supabase email/password and Google OAuth flows, password reset/update, protected pages, and safe post-auth redirects.
- Private recipe CRUD, structured ingredients and instructions, notes, image uploads, collections, favorites, search/filter/sort, and cooking mode with ingredient checklist and timer.
- Explicit publish/unpublish actions, public recipe discovery/detail pages, canonical and Open Graph metadata, sitemap, and Recipe JSON-LD.
- URL, pasted-text, and video import workflows with database-backed job status, source attribution, manual correction, deterministic Schema.org Recipe JSON-LD extraction, and optional Gemini-assisted extraction.
- Video upload analysis through Gemini, plus direct YouTube URL analysis where supported. Instagram/Facebook acquisition requires eligible Meta-authorized public professional media; TikTok oEmbed provides metadata only and requires a user-uploaded video for analysis.
- HTTP(S)-only server-side page fetching with public-address DNS checks and connection pinning, redirect validation, size/content/time limits, robots checks, and permitted platform access only.
- State-changing API origin checks, bounded JSON/multipart parsing, and baseline security response headers.
- Supabase migration for profiles, recipes, private notes, ingredients, instructions, collections, collection items, favorites, import jobs, source metadata, RLS, explicit publication functions, and private image storage.

## Architecture

- `app/`: App Router pages, server actions, authentication callback, metadata routes, and Route Handlers.
- `components/`: reusable UI and interactive recipe/auth/import flows.
- `lib/recipes/`: recipe input schemas, data queries, and quantity parsing/scaling.
- `lib/importing/`: platform identification, safe fetching, structured extraction, evidence validation, and an OpenAI-compatible provider adapter behind an application-owned interface.
- `lib/supabase/`: server and browser Supabase clients.
- `supabase/migrations/`: database schema, RLS policies, publication functions, and Storage policies.
- `tests/`: focused Vitest tests for URL safety, JSON-LD extraction, robots rules, and quantities.
- `docs/`: product and technical specifications. See the as-built notes in the architecture, database, API, security, and implementation documents for known differences and limitations.

The web app runs on Vercel and uses Supabase PostgreSQL, Auth, and Storage. Recipe imports run synchronously in the web request and are recorded in PostgreSQL; no separate worker or paid queue is required. Expo/React Native remains a possible later client.

## Requirements

- Node.js 20.9 or newer (Node.js 22 LTS recommended).
- npm.
- A Supabase project for authentication and persisted recipes. The public landing page and login screen can be previewed without credentials, but data-backed functionality requires Supabase configuration.

## Local setup

1. Install packages and create a local environment file:

   ```sh
   npm ci
   cp .env.example .env.local
   ```

2. Follow [`docs/SUPABASE_STAGING.md`](docs/SUPABASE_STAGING.md) to create a fresh staging project, apply the migration, configure Auth, and verify database access.

3. Copy the project URL and publishable key to `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The app also accepts the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` name. The current app does not need or use a service-role key.

4. Run the application:

   ```sh
   npm run dev
   ```

   Visit <http://localhost:3000>.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Yes for auth links/deployment | Canonical app origin, e.g. `http://localhost:3000` locally. |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes for app data/auth | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes for app data/auth | Current browser-safe Supabase publishable key. Legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` is accepted as a fallback. |
| `AI_API_KEY` | No | Server-side Gemini API key used by text and video extraction. Keep it only in `.env.local` and hosting secrets. |
| `AI_BASE_URL` | No | OpenAI-compatible text extraction API base URL; defaults to `https://api.openai.com/v1`. Gemini's OpenAI-compatible endpoint is supported. |
| `AI_MODEL` | No | Model identifier shared by configured text/video extraction. AI is disabled unless key and model are set. |
| `RECIPE_VIDEO_MAX_BYTES` | No | Uploaded video limit in bytes; defaults to 50 MiB and accepts 5–100 MiB. Supabase bucket limit must be at least this high. |
| `META_GRAPH_ACCESS_TOKEN` | No | Optional server-only Meta token for permitted Instagram/Facebook media access. It does not grant universal access. |
| `META_IG_PROFESSIONAL_ID` | No | Optional Instagram professional account ID for Business Discovery. |

Never commit `.env.local` or real credentials. `.env.example` contains placeholders only. Do not configure a service-role key for this app.

## Development and verification

```sh
npm run dev       # local development server
npm run typecheck # TypeScript
npm run lint      # ESLint
npm test          # focused Vitest suite
npm run build     # optimized production build
npm start         # serve the production build
```

## Deployment

1. Create a Supabase project and follow [`docs/SUPABASE_STAGING.md`](docs/SUPABASE_STAGING.md) to configure Auth and apply the migration before using the app.
2. Configure Vercel with the environment variables above. Add the deployed app URL to `NEXT_PUBLIC_APP_URL`.
3. Configure Supabase Auth site URL and redirect allowlist for the deployed domain; configure Google OAuth separately if desired.
4. Deploy the Next.js app to Vercel and verify sign-in, recipe ownership/RLS, image access, and publish/unpublish behavior with separate test accounts.
5. Configure `AI_API_KEY`, `AI_MODEL`, and optionally `AI_BASE_URL` only if AI extraction is wanted. No credentials or external services are provisioned by this repository.

## Current limitations

- Supabase must be configured and the migration applied for authentication, persistence, uploads, imports, and discovery. Migration syntax and basic RLS behavior were smoke-tested against disposable PostgreSQL with mocked Supabase schemas, but not against a live Supabase project.
- Google OAuth requires dashboard credentials. AI extraction is optional and requires a compatible provider key/model.
- Platform video analysis is best-effort, not universal: YouTube URL input depends on Gemini's supported source access; Instagram/Facebook media requires suitable Meta permissions and eligible public professional accounts; TikTok links provide metadata only and require video upload. No login-wall, anti-bot, or access-control bypass is performed.
- Website and video imports run synchronously in a web request. Video analysis can exceed serverless request-duration limits for large or long videos; use small clips and verify the deployed platform's function duration before production. There is no independent retrying worker.
- The cookbook loads up to 1,000 owned recipes before applying filters and page slicing; this is appropriate only for a small initial library and should become server-side query pagination for larger collections.
- The import quota is per authenticated user (20 jobs per 24 hours); there is no distributed per-IP limiter.
- A nonce-based Content Security Policy and hosting-network egress restrictions remain deployment hardening work.
- Offline support is an offline fallback page, not offline recipe synchronization.
- Automated coverage is currently focused unit testing. Basic private/public RLS behavior was manually exercised in a disposable PostgreSQL instance; authentication, real Supabase RLS/Storage policies, API workflows, and live provider behavior still need configured integration tests.
- Native iOS/Android clients, nutrition data, comments, and recommendation features are not included.
