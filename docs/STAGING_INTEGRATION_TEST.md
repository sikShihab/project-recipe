# Supabase staging integration test

## Result

**Status: blocked before live Supabase access.** During this test session, the repository had no `.env.local`, and the process environment had none of the required Supabase URL or publishable/anon key variables. No Supabase credentials were printed, requested, or added. The staging project could not be contacted, so no migration status was queried, no migration was rerun, and no accounts, recipes, or other staging records were created or changed.

The source config accepts `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (preferred) and the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The app uses that public key with a user-scoped Supabase client; no service-role key is required. A missing-key scan of current browser bundles found no service-role/secret-key markers. Runtime bundle exposure with staging configured remains unverified.

## Feature-by-feature results

| Area | Result | Evidence / limitation |
| --- | --- | --- |
| Supabase connection using publishable key | **Not run** | Required staging URL/key were absent. |
| Migration application/status | **Not run against staging** | Did not blindly rerun migrations. The migration previously applied to a disposable local PostgreSQL harness; that is not evidence of this project's migration state. |
| Email registration/login/logout/session/reset | **Not run** | Requires live Auth and configured email behavior/accounts. |
| Google OAuth and callbacks | **Not run** | Requires Google provider configuration and credentials. Redirect handling was inspected in source; no live callback exchange occurred. |
| Protected routes | **Local unauthenticated smoke test passed** | Dashboard, cookbook, new recipe, collections, favorites, settings, import, and share redirect to login and preserve their requested path when Supabase setup is absent. This test found and fixed a layout redirect that previously replaced the original destination with `/dashboard`; import/share now also have explicit route guards. Signed-in route access remains unverified. |
| Recipe create/edit/delete/private/publish | **Not run** | Requires authenticated Data API access. |
| Two-user private-data isolation | **Not run against staging** | RLS behavior was previously exercised in disposable PostgreSQL only. |
| Collections, favorites, search, discovery | **Not run** | Requires Supabase data. |
| Image uploads and Storage policies | **Not run** | Requires live Storage and authenticated users. |
| URL import, failures, partial extraction, manual correction | **Not run against live data** | Import parser and SSRF controls have unit coverage; live persistence and job transitions need Supabase. |
| Missing-information behavior | **Unit coverage only** | Current tests validate null/missing extraction fields; live imported drafts were not created. |
| Quota | **Not run against staging** | Database quota rejected job 21 in a disposable PostgreSQL test, not the managed project. |
| Unauthorized API requests | **Local smoke test passed** | Same-origin unauthenticated import returned 401; cross-origin mutation returned 403. No authenticated cross-user API request was possible. |
| Browser console/network | **Local smoke test passed with limits** | Landing/login had zero browser console errors or warnings. No Supabase network calls occurred because credentials were absent. |
| Server logs | **Local only** | Local Next.js server served the smoke-tested pages/routes. Staging/API/Auth logs were unavailable. |
| Secret exposure | **Partial check passed** | No local service-role/secret credentials were configured and no matching markers were found in generated browser JS. A configured runtime bundle audit remains required. |

## Fixes made during the test

- Removed the app-shell auth redirect that pre-empted route-specific `next` paths. Individual private pages now own their authentication guard, and the import/share pages explicitly require a user. This preserves post-login routing while retaining page-level access checks.
- Did not alter external Supabase settings, create test data, rerun a migration, deploy, commit, or push.

## Required before retry

1. Provide the staging values locally in ignored `.env.local` (never commit them): `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The legacy anon-key variable is supported, but use the publishable key if available.
2. Restart the Next.js process after configuring environment values.
3. Use disposable test email accounts and records. Complete two-user RLS, CRUD, publication, Storage, import/quota, auth/session, callback, and browser network tests as listed in `SUPABASE_STAGING.md`.
4. First query `supabase_migrations.schema_migrations` and the schema/policy inventory to establish whether the migration has already been applied. Do not execute it again if the objects/migration record already exist.
5. Remove test records only with explicit approval; this run created none.

## Recommendation

**Not ready to declare hosted staging integration verified.** It is ready to connect to staging once the local environment is configured, but hosted staging should not be treated as acceptance-tested until live Auth, RLS with two users, Storage, CRUD/publication, import/quota, and redirect flows pass.
