# Project Recipe Database Schema

The initial implementation is defined by `supabase/migrations/202612210001_initial_schema.sql`. Supabase supplies `auth.users`, `auth.uid()`, Storage, and the `storage.foldername()` helper. Apply the migration to a Supabase project before using data-backed features.

## Relationships

```text
auth.users 1──1 profiles
auth.users 1──N recipes
recipes    1──N recipe_ingredients
recipes    1──N recipe_instructions
recipes    1──1 recipe_private_notes
recipes    1──N recipe_source_metadata
recipes    1──N recipe_import_jobs (optional recipe link)
users      N──N recipes via recipe_favorites
users      1──N recipe_collections
collections N──N recipes via recipe_collection_items
```

Recipe content and its ordered child rows are saved in one `save_recipe_content` database function. Import evidence is stored on the associated `recipe_import_jobs.evidence` JSONB column. Separate `recipe_field_evidence` rows are not currently implemented.

## Tables

### `profiles`

`id` is the primary key and references `auth.users(id)` with cascade deletion. `display_name`, `avatar_url`, and `created_at`/`updated_at` hold optional profile details. A trigger creates a profile from the new user's Supabase Auth metadata.

### `recipes`

Stores `owner_id`, nullable `title` and `description`, optional `image_path`, prep/cook/total times, servings, difficulty, cuisine, category, dietary labels, and tags. `visibility` is `draft` or `published`; new rows default to `draft`, and `published_at` must be set exactly when published. `import_status` is one of `not_imported`, `pending`, `processing`, `completed`, `partially_completed`, or `failed`. Audit timestamps are maintained by a trigger.

Fields absent from the source remain nullable. A recipe with no title can remain a private imported draft; the publish function requires a non-empty title.

### `recipe_private_notes`

One row per recipe, keyed by `recipe_id`, with an `owner_id` and private `notes`. Notes are isolated from the public recipe projection and protected by owner-only RLS.

### `recipe_ingredients`

Ordered child rows with `position`, `name`, nullable `quantity`, `unit`, `normalized_quantity`, `normalized_unit`, `preparation`, and `original_text`, plus `is_ambiguous` and timestamps. `(recipe_id, position)` is unique. Unknown quantities and units remain null; original wording is preserved when a line is ambiguous.

### `recipe_instructions`

Ordered rows with `position`, `instruction`, optional `duration_minutes` and `original_text`, plus timestamps. `(recipe_id, position)` is unique. Instructions and times are not synthesized.

### `recipe_collections` and `recipe_collection_items`

Collections belong to an `owner_id` and have a unique owner/name pair, optional description, and timestamps. Membership uses the composite key `(collection_id, recipe_id)` and records `added_at`.

### `recipe_favorites`

The composite key `(user_id, recipe_id)` prevents duplicate favorites. A favorite can reference the user's own recipe or a published recipe.

### `recipe_import_jobs`

Stores `user_id`, optional `recipe_id`, optional `source_url`, `status`, safe `error_code`/`error_message`, JSONB `evidence`, timestamps, and `finished_at`. Job status is `pending`, `processing`, `completed`, `partially_completed`, or `failed`. Jobs are processed synchronously by the current Route Handler; the table persists progress and results but does not itself run a background queue. Insert triggers force the authenticated owner, current creation time, and `processing` status, then serialize quota checks (20 jobs per 24 hours) with a transaction advisory lock. Updates are column-limited, status transitions are constrained, referenced recipes must be owned, and users cannot delete jobs or backdate them to bypass the quota.

### `recipe_source_metadata`

Stores source/canonical URLs, observed platform, source title, creator name, attribution, and access/creation timestamps. Public recipe views include source attribution fields only when the parent recipe is published; private notes and import evidence are excluded.

## Indexes and integrity

The migration indexes owner/update time, publication time for published recipes, category, cuisine, recipe-child ordering, job owner/creation time, source-to-recipe, and collection-item recipe lookup. Foreign keys cascade recipe deletion to children. Durations and servings are constrained; title remains nullable until publication.

The private image bucket is `recipe-images`, limited to JPEG, PNG, and WebP files up to 5 MiB. Object names are generated as `<owner-uuid>/<recipe-uuid>/<random-uuid>.<extension>`.

## Row Level Security and grants

RLS is enabled on all application tables in the migration.

| Table | Read access | Write access |
| --- | --- | --- |
| `profiles` | Authenticated owner only | Owner may change display name/avatar only |
| `recipes` | Owner, or any reader when published | Owner creates draft, updates only explicitly granted content columns, and deletes. Publication fields are not directly granted for update. |
| `recipe_private_notes` | Owner only | Owner only |
| `recipe_ingredients`, `recipe_instructions` | Parent recipe owner or public if parent is published | Parent recipe owner |
| `recipe_collections` | Owner only | Owner |
| `recipe_collection_items` | Owner of the collection | Owner of the collection; recipe must also be owned or published |
| `recipe_favorites` | Owner only | Owner may favorite owned or published recipes |
| `recipe_import_jobs` | Requesting user only | Requesting user only; current authenticated client writes its own job lifecycle |
| `recipe_source_metadata` | Parent recipe owner or public when parent is published | Parent recipe owner |

`publish_recipe(uuid)` and `unpublish_recipe(uuid)` are `SECURITY DEFINER` functions with a fixed search path and ownership checks through `auth.uid()`. They are the only granted operations that change visibility. Publishing also requires a title. The `save_recipe_content(uuid,jsonb)` function checks the caller owns the target recipe, then replaces its ingredient and instruction rows and updates private notes.

Storage policies permit an authenticated owner to manage objects under their own folder and permit reads only when the object belongs to a published recipe or its owner. The application additionally checks recipe ownership/publication before issuing a five-minute signed URL.

## Known gaps and verification

- The schema has normalized quantity columns but the current editor/import workflow does not calculate or persist normalized measurements.
- Evidence is stored as job-level JSONB rather than independently addressable per-field rows.
- The migration was executed against a disposable local PostgreSQL instance with minimal Supabase `auth`/`storage` schema stubs. Smoke checks confirmed private recipes are hidden from anonymous and other-user roles and explicit publication exposes them. This is not a substitute for testing against a real Supabase project and its managed policies/helpers.
- A job row is private to its requesting user; even with constrained transitions, do not treat caller-visible job status/evidence as a privileged external audit signal.
