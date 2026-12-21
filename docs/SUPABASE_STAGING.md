# Supabase staging setup

This runbook configures a **new, empty staging project** for Project Recipe. It does not configure a production project. No Supabase credentials belong in source control, and the application does not require the service-role key.

## 1. Create a staging project

1. Sign in to the Supabase dashboard and create an organization if needed.
2. Choose **New project**, select the correct organization, and name it (for example, `project-recipe-staging`).
3. Use a strong, unique database password and store it in an approved password manager. It is not an application environment variable.
4. Choose a region near the expected staging users and wait for project provisioning to finish.
5. In **Project Settings → API** (or **Project Settings → API Keys**, depending on dashboard version), copy the **Project URL** and the **publishable key**. Use the `sb_publishable_...` key when available. Do not copy or distribute the `service_role` / `sb_secret_...` key.

## 2. Add local environment values

1. In the repository, run `cp .env.example .env.local`.
2. Set these required values in `.env.local`:

   ```dotenv
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

   Use the URL and publishable key from the staging project. Keep `.env.local` local and untracked. The legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` variable is supported if an older Supabase project only provides an anon key, but prefer the publishable key.

3. Leave `AI_API_KEY` and `AI_MODEL` unset for the first integration. AI extraction is optional. No service-role key is needed; do not add one to `.env.local` or Vercel for this application.

## 3. Apply the migration to the empty project

The migration expects a Supabase-managed project with its `auth` and `storage` schemas and roles. A new Supabase project provides these. It creates `pgcrypto` if not already available and uses PostgreSQL built-ins; it does not require other extensions.

1. Confirm this is the newly created, empty staging project—not production or a project with an existing Project Recipe schema.
2. Open **SQL Editor → New query** in the Supabase dashboard.
3. Open `supabase/migrations/202612210001_initial_schema.sql` locally and paste its complete contents into the query editor.
4. Review the project selector and SQL one more time, then run it once. Wait for successful completion of the full script.
5. If any statement fails, stop and record the first database error. Do not repeatedly rerun the whole script over partially-created objects. Because this runbook targets a disposable empty staging project, the safe recovery is to create a fresh staging project and retry after resolving the cause.
6. Do not edit an already-applied migration. Future schema changes should be delivered as a new, ordered migration and applied through a tracked migration workflow.

This migration creates the application tables and indexes; profile, timestamp, import-quota, and import-state triggers; publication and recipe-save functions; table grants and RLS policies; and the private `recipe-images` bucket and its Storage policies. It references `auth.users`, `auth.uid()`, Supabase roles, `storage.buckets`, `storage.objects`, and `storage.foldername()`, which are supplied by Supabase. It does not create Supabase Auth users, enable OAuth providers, or configure dashboard email settings.

## 4. Check the migration and RLS policy inventory

In **SQL Editor**, run the following read-only checks. The SQL Editor uses an administrative role, so these checks inspect configuration; they do **not** prove that RLS filters real user requests.

```sql
-- Application tables must all have RLS enabled.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'profiles', 'recipes', 'recipe_private_notes', 'recipe_ingredients',
    'recipe_instructions', 'recipe_collections', 'recipe_collection_items',
    'recipe_favorites', 'recipe_import_jobs', 'recipe_source_metadata'
  )
order by c.relname;

-- Review all application table policies and their role/command scope.
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- Storage bucket must be private and have its owner/public-read policies.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'recipe-images';
select policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

-- Confirm core database functions and required extension are installed.
select extname from pg_extension where extname = 'pgcrypto';
select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'publish_recipe', 'unpublish_recipe', 'save_recipe_content',
    'enforce_recipe_import_job_quota', 'validate_recipe_import_job_update',
    'set_updated_at', 'create_profile_for_new_user'
  )
order by routine_name;
```

Expect all ten tables to report `rls_enabled = true`, a private bucket (`public = false`) with a 5 MiB limit, the listed functions, and policies for application tables and `storage.objects`. Review the output before using staging. The SQL Editor owner bypasses RLS, so do not use it to test private-data isolation.

## 5. Configure Supabase Auth

### Email and password

1. In **Authentication → Sign In / Providers** (dashboard wording may be **Authentication → Providers**), open **Email** and ensure email/password sign-in is enabled.
2. Keep email confirmation enabled for staging if testing the normal confirmation flow. To receive confirmation and password-reset emails reliably outside a limited test setup, configure SMTP under the project’s Auth email settings. Never commit SMTP credentials.
3. In **Authentication → URL Configuration**, set **Site URL** to `http://localhost:3000` for local testing.
4. Add `http://localhost:3000/auth/callback` to **Redirect URLs**. The app supplies this callback for email confirmation and password reset, with a `next` query parameter. Keep the allowed destination narrow; do not use a broad wildcard for unrelated hosts.
5. Create a test account from the app’s `/signup` page. Complete the confirmation link and verify it returns to `/dashboard`. Test login, logout, reset-password email, and password update.

For hosted staging, set `NEXT_PUBLIC_APP_URL` and the Supabase **Site URL** to the exact HTTPS staging origin (no trailing slash), and add `https://YOUR_STAGING_HOST/auth/callback` to **Redirect URLs**. Retain the localhost callback if local testing will continue. Do not allow arbitrary preview domains; add only the exact preview host(s) required.

### Google OAuth (optional for first staging pass)

Email/password works without Google credentials. To enable Google:

1. In Google Cloud Console, create/select a project, configure the OAuth consent screen, and create an OAuth client ID for a **Web application**.
2. In the OAuth client, add the app's local and staging origins as authorized JavaScript origins only if Google requires them for the selected flow.
3. In Supabase **Authentication → Sign In / Providers → Google**, enable Google and copy the **Supabase callback URL** displayed there. It has the form `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
4. In the Google OAuth client, add that Supabase URL as an **Authorized redirect URI**. Do not enter the app's `/auth/callback` URL as Google's redirect URI; Supabase is the OAuth broker.
5. Paste the Google client ID and client secret into the Supabase Google provider fields and save. These are dashboard secrets; do not put them in the repository or `NEXT_PUBLIC_*` variables.
6. Ensure the app callback URLs from the email/password section are in Supabase **Redirect URLs**. The app initiates OAuth with `https://YOUR_STAGING_HOST/auth/callback?next=%2Fdashboard`; the callback exchanges the code and only permits an in-origin path. Test a successful sign-in, cancel/error behavior, and a malicious `next` value such as `//example.com` (it must fall back to `/dashboard`).

## 6. Start the app and perform the first smoke test

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run dev
```

Open `http://localhost:3000`. Test email confirmation/sign-in, dashboard load, manual private recipe creation/edit/deletion, collection and favorite operations, image upload, and explicit publish/unpublish. Verify the app works with no service-role key configured.

To run hosted staging, add only the three required values (`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) using the hosting provider's environment-variable UI, scoped to the staging environment. Never paste secrets into source files, build logs, issues, or chat. Rebuild/redeploy after changing environment values.

## Video import Storage

The migrations create two private buckets:

- `recipe-images`: recipe images, limited to 5 MiB and JPEG/PNG/WebP.
- `recipe-video-imports`: temporary user-uploaded videos, limited to 100 MiB and the supported video MIME types. The application defaults to 50 MiB (`RECIPE_VIDEO_MAX_BYTES=52428800`) and removes the temporary object after processing.

For an existing project that has already applied the initial schema, apply the new migration without editing or re-running the old migration:

```sh
npx supabase db push --remote
```

The video bucket is private. Authenticated users can upload, read, and delete only objects under their own user-ID folder. The video import route independently checks the configured byte limit and file signature before sending the video to Gemini. Do not make this bucket public.

## Database security and migration history

The recipe save/publish RPCs are intentionally `SECURITY DEFINER`: the application does not grant authenticated clients direct write privileges on the underlying recipe tables. Each function uses a fixed `search_path` and checks `auth.uid()` plus recipe ownership before changing data. Do not convert these functions to `SECURITY INVOKER` unless the table grants and RLS model are redesigned and verified together. Anonymous execution is revoked; the remaining Supabase linter warning for authenticated execution is expected for these owner-checked RPCs.

The current connected Project Recipe database has applied the video bucket, RPC permission, policy overlap, foreign-key index, and guarded RPC migrations. The repository migration filenames use the exact versions recorded by Supabase so a linked checkout can compare migration history correctly. For an existing linked project, inspect first with `npx supabase migration list --remote`, then use `npx supabase db push --remote` only when the local and remote histories show pending migrations. Never re-run SQL manually or edit an applied migration to force it into sync.

A transactional smoke test was run as the `authenticated` database role using the existing test account context: create recipe via `save_recipe_content`, publish, unpublish, then rollback. All test writes were rolled back. This validates the RPC privilege path, not full browser-level cross-user RLS behavior.

## 7. Behavioral RLS verification after connecting

Create two separate staging test accounts, **Alice** and **Bob**, through the app. Use the browser sessions and normal app/API requests; do not run the behavior checks as the SQL Editor owner.

1. As Alice, create a private recipe with a distinctive title and at least one ingredient, instruction, source record, and private note.
2. As Bob and while signed out, request Alice's recipe detail and private API records. Private recipe, notes, import evidence/jobs, and owner-only collections must not be readable. Do not infer this only from a hidden UI link; verify the request response.
3. As Alice, publish the recipe through the explicit publish control. Verify signed-out and Bob sessions can read the published recipe and intended ingredients/instructions/source attribution, but not Alice's private note or import evidence.
4. As Bob, attempt to update/delete Alice's recipe, directly change `visibility` through the Supabase Data API, call `publish_recipe`/`unpublish_recipe` with Alice's ID, and access/replace/delete Alice's image object. Each unauthorized operation must fail or return a non-disclosing not-found response.
5. As Alice, unpublish and verify signed-out and Bob sessions can no longer read the recipe or its children. Verify Alice can still edit and delete it.
6. Verify own collection/favorite CRUD, image upload and signed-image access, recipe deletion cascades, and profile creation after a new Auth user is created.
7. Repeat key checks with only the publishable key and user session—never a service-role key. Admin SQL queries can inspect records/policies but must not be used as evidence that RLS works.

## 8. Authentication redirect map

| Flow | `redirectTo` / app callback | Allowed in Supabase Redirect URLs |
| --- | --- | --- |
| Email confirmation | `{NEXT_PUBLIC_APP_URL}/auth/callback?next=/dashboard` | `{APP_ORIGIN}/auth/callback` |
| Password reset | `{NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password` | `{APP_ORIGIN}/auth/callback` |
| Google OAuth | `{NEXT_PUBLIC_APP_URL}/auth/callback?next={encoded-safe-path}` | `{APP_ORIGIN}/auth/callback` |
| Google provider redirect | Supabase's `/auth/v1/callback` | Add to Google Cloud OAuth client's Authorized redirect URIs, not the Supabase redirect allowlist |

`NEXT_PUBLIC_APP_URL` must be the exact application origin, including scheme and host, with no path or trailing slash (for example `https://recipe-staging.example.com`). The `next` value is restricted to an in-app path by `safeRedirectPath`.

## 9. CSP hardening plan (not yet enabled)

The current app deliberately does not send a Content-Security-Policy header. A premature static CSP can break Next.js App Router's runtime scripts, Supabase browser calls, image display, OAuth flows, or the Vercel deployment. Do not add a generic policy or weaken it with `unsafe-inline`/`unsafe-eval` merely to make pages render.

Before production, implement and validate a **deployment-specific nonce-based policy**:

1. Inventory scripts, styles, image hosts, Supabase project origins, and any hosting/monitoring endpoints used by the actual deployment. Keep AI provider access server-side; it should not need a browser `connect-src` exception.
2. In Next.js middleware/proxy using the version-appropriate API, generate a fresh cryptographically random nonce per request. Pass a CSP containing that nonce on the request so Next.js can attach it to framework-generated scripts, and return the matching policy on the response. Account for dynamic rendering implications and preserve existing security headers.
3. Start in staging with a report-only policy and a monitored report endpoint. Candidate directives to tune include `default-src 'self'`, nonce-based `script-src` plus `'strict-dynamic'`, `style-src` appropriate to the rendered app, `img-src 'self' data: blob: https://YOUR_PROJECT_REF.supabase.co`, `connect-src 'self' https://YOUR_PROJECT_REF.supabase.co` (and `wss:` only if used), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `frame-ancestors 'none'`. Add only origins confirmed by reports and source inspection.
4. Test page rendering, client navigation, auth/session refresh, OAuth callback, image upload/display, PWA registration, and production build with CSP report-only. Fix violations at their source instead of broadly allowing hosts.
5. Promote the exact tested policy to enforcement in staging. Re-run end-to-end flows and inspect reports; only then apply the same policy to production. Keep development behavior separate where Next.js development tooling needs additional sources.

The report endpoint must reject oversized/untrusted reports and avoid retaining sensitive request data. `frame-ancestors` must be delivered as an HTTP response header. CSP testing remains a release gate; it is not claimed complete by the current baseline security headers.

## 10. Integration tests to run after connection

The repository currently has unit tests for import validation, extraction, and quantities, plus disposable PostgreSQL migration/RLS smoke testing. It does **not** have live Supabase Auth, Data API, Storage, or browser end-to-end integration tests. Add/run these against an isolated staging project before relying on the integration:

- Auth: email confirmation, password sign-in/out, reset and update, cookie persistence/refresh/expiry, Google OAuth success/cancel, allowed redirects, and rejection of external `next` destinations.
- RLS/Data API: anonymous, owner, and second-user reads/writes for all ten public tables; private/public recipes and child rows; private notes, jobs/evidence, collections, favorites, and source metadata; direct visibility-column tampering; owner-only publish/unpublish RPC; profile trigger; deletion cascades.
- Storage: private bucket configuration, permitted MIME/size limits, image upload/signature validation, owner path checks, other-user denial, published image access, unpublish revocation, short-lived signed URL behavior, and deletion cleanup.
- Application workflows: recipe create/update/delete with ingredients and instructions, collections/favorites/search, failed and successful imports, import quota and status transition behavior, image routes, and public discovery after publish/unpublish.
- Deployment: app works without `SUPABASE_SERVICE_ROLE_KEY`; exact origin/callback settings work on staging HTTPS; request security headers are present; CSP report-only produces no unexplained violations before enforcement.

Use disposable recipes and test accounts only. Never test destructive cases against real user data. Delete the staging project or test records after the test cycle if they are no longer needed.
