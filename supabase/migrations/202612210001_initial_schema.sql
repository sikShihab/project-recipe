create extension if not exists pgcrypto;

create type public.recipe_visibility as enum ('draft', 'published');
create type public.recipe_import_status as enum (
  'not_imported',
  'pending',
  'processing',
  'completed',
  'partially_completed',
  'failed'
);
create type public.recipe_import_job_status as enum (
  'pending',
  'processing',
  'completed',
  'partially_completed',
  'failed'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text,
  description text,
  image_path text,
  prep_time_minutes integer check (prep_time_minutes is null or prep_time_minutes between 0 and 10080),
  cook_time_minutes integer check (cook_time_minutes is null or cook_time_minutes between 0 and 10080),
  total_time_minutes integer check (total_time_minutes is null or total_time_minutes between 0 and 20160),
  servings numeric(8, 2) check (servings is null or servings > 0),
  difficulty text check (difficulty is null or difficulty in ('easy', 'medium', 'hard')),
  cuisine text,
  category text,
  dietary_labels text[] not null default '{}',
  tags text[] not null default '{}',
  visibility public.recipe_visibility not null default 'draft',
  published_at timestamptz,
  import_status public.recipe_import_status not null default 'not_imported',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recipes_publication_consistency check (
    (visibility = 'published' and published_at is not null)
    or (visibility = 'draft' and published_at is null)
  )
);

create table public.recipe_private_notes (
  recipe_id uuid primary key references public.recipes(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  notes text not null default '' check (length(notes) <= 20000),
  updated_at timestamptz not null default now()
);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null,
  quantity numeric(12, 4),
  unit text,
  normalized_quantity numeric(12, 4),
  normalized_unit text,
  preparation text,
  original_text text,
  is_ambiguous boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipe_id, position)
);

create table public.recipe_instructions (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  position integer not null check (position >= 0),
  instruction text not null,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 0 and 10080),
  original_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipe_id, position)
);

create table public.recipe_collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table public.recipe_collection_items (
  collection_id uuid not null references public.recipe_collections(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, recipe_id)
);

create table public.recipe_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table public.recipe_import_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id uuid references public.recipes(id) on delete set null,
  source_url text,
  status public.recipe_import_job_status not null default 'pending',
  error_code text,
  error_message text,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);

create function public.enforce_recipe_import_job_quota()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  authenticated_user uuid := auth.uid();
begin
  if authenticated_user is null or new.user_id is distinct from authenticated_user then
    raise exception 'Import jobs must belong to the authenticated user'
      using errcode = '42501';
  end if;
  if new.source_url is not null and length(new.source_url) > 2048 then
    raise exception 'Import source URL is too long'
      using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(authenticated_user::text, 0));
  if (
    select count(*)
    from public.recipe_import_jobs
    where user_id = authenticated_user
      and created_at >= now() - interval '24 hours'
  ) >= 20 then
    raise exception 'import_rate_limit'
      using errcode = 'P0001';
  end if;

  new.recipe_id := null;
  new.status := 'processing';
  new.error_code := null;
  new.error_message := null;
  new.evidence := '{}'::jsonb;
  new.created_at := now();
  new.updated_at := now();
  new.finished_at := null;
  return new;
end;
$$;

create trigger recipe_import_jobs_enforce_quota
  before insert on public.recipe_import_jobs
  for each row execute function public.enforce_recipe_import_job_quota();

create function public.validate_recipe_import_job_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.user_id is distinct from old.user_id
    or new.created_at is distinct from old.created_at then
    raise exception 'Import job ownership and creation time cannot be changed'
      using errcode = '42501';
  end if;
  if new.status is distinct from old.status
    and not (old.status = 'processing' and new.status in ('completed', 'partially_completed', 'failed')) then
    raise exception 'Invalid import job status transition'
      using errcode = '42501';
  end if;
  if new.recipe_id is not null and not exists (
    select 1 from public.recipes
    where id = new.recipe_id and owner_id = auth.uid()
  ) then
    raise exception 'Import job recipe must belong to the authenticated user'
      using errcode = '42501';
  end if;
  if pg_column_size(new.evidence) > 200000 then
    raise exception 'Import job evidence is too large'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger recipe_import_jobs_validate_update
  before update on public.recipe_import_jobs
  for each row execute function public.validate_recipe_import_job_update();

create table public.recipe_source_metadata (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  source_url text not null,
  canonical_url text,
  source_platform text,
  source_title text,
  creator_name text,
  attribution text,
  accessed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index recipes_owner_updated_idx on public.recipes(owner_id, updated_at desc);
create index recipes_public_created_idx on public.recipes(visibility, published_at desc)
  where visibility = 'published';
create index recipes_category_idx on public.recipes(category);
create index recipes_cuisine_idx on public.recipes(cuisine);
create index recipe_ingredients_recipe_position_idx on public.recipe_ingredients(recipe_id, position);
create index recipe_instructions_recipe_position_idx on public.recipe_instructions(recipe_id, position);
create index recipe_import_jobs_user_created_idx on public.recipe_import_jobs(user_id, created_at desc);
create index recipe_source_metadata_recipe_idx on public.recipe_source_metadata(recipe_id);
create index recipe_collection_items_recipe_idx on public.recipe_collection_items(recipe_id);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger recipes_set_updated_at before update on public.recipes
  for each row execute function public.set_updated_at();
create trigger recipe_private_notes_set_updated_at before update on public.recipe_private_notes
  for each row execute function public.set_updated_at();
create trigger ingredients_set_updated_at before update on public.recipe_ingredients
  for each row execute function public.set_updated_at();
create trigger instructions_set_updated_at before update on public.recipe_instructions
  for each row execute function public.set_updated_at();
create trigger collections_set_updated_at before update on public.recipe_collections
  for each row execute function public.set_updated_at();
create trigger import_jobs_set_updated_at before update on public.recipe_import_jobs
  for each row execute function public.set_updated_at();

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create function public.publish_recipe(p_recipe_id uuid)
returns public.recipes
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_recipe public.recipes;
begin
  update public.recipes
  set visibility = 'published', published_at = coalesce(published_at, now())
  where id = p_recipe_id
    and owner_id = auth.uid()
    and nullif(trim(title), '') is not null
  returning * into updated_recipe;

  if updated_recipe.id is null then
    raise exception 'Recipe not found, not owned, or title is required'
      using errcode = 'P0001';
  end if;

  return updated_recipe;
end;
$$;

create function public.unpublish_recipe(p_recipe_id uuid)
returns public.recipes
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_recipe public.recipes;
begin
  update public.recipes
  set visibility = 'draft', published_at = null
  where id = p_recipe_id and owner_id = auth.uid()
  returning * into updated_recipe;

  if updated_recipe.id is null then
    raise exception 'Recipe not found or not owned'
      using errcode = 'P0001';
  end if;

  return updated_recipe;
end;
$$;

create function public.save_recipe_content(p_recipe_id uuid, p_content jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_id uuid;
  item jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_recipe_id is null then
    insert into public.recipes (
      owner_id, title, description, prep_time_minutes, cook_time_minutes,
      total_time_minutes, servings, difficulty, cuisine, category,
      dietary_labels, tags, import_status
    ) values (
      auth.uid(),
      nullif(trim(p_content ->> 'title'), ''),
      nullif(p_content ->> 'description', ''),
      nullif(p_content ->> 'prep_time_minutes', '')::integer,
      nullif(p_content ->> 'cook_time_minutes', '')::integer,
      nullif(p_content ->> 'total_time_minutes', '')::integer,
      nullif(p_content ->> 'servings', '')::numeric,
      nullif(p_content ->> 'difficulty', ''),
      nullif(p_content ->> 'cuisine', ''),
      nullif(p_content ->> 'category', ''),
      coalesce(array(select jsonb_array_elements_text(p_content -> 'dietary_labels')), '{}'),
      coalesce(array(select jsonb_array_elements_text(p_content -> 'tags')), '{}'),
      coalesce(nullif(p_content ->> 'import_status', '')::public.recipe_import_status, 'not_imported')
    ) returning id into target_id;
  else
    select id into target_id
    from public.recipes
    where id = p_recipe_id and owner_id = auth.uid()
    for update;
    if target_id is null then
      raise exception 'Recipe not found or not owned' using errcode = 'P0002';
    end if;

    update public.recipes set
      title = nullif(trim(p_content ->> 'title'), ''),
      description = nullif(p_content ->> 'description', ''),
      prep_time_minutes = nullif(p_content ->> 'prep_time_minutes', '')::integer,
      cook_time_minutes = nullif(p_content ->> 'cook_time_minutes', '')::integer,
      total_time_minutes = nullif(p_content ->> 'total_time_minutes', '')::integer,
      servings = nullif(p_content ->> 'servings', '')::numeric,
      difficulty = nullif(p_content ->> 'difficulty', ''),
      cuisine = nullif(p_content ->> 'cuisine', ''),
      category = nullif(p_content ->> 'category', ''),
      dietary_labels = coalesce(array(select jsonb_array_elements_text(p_content -> 'dietary_labels')), '{}'),
      tags = coalesce(array(select jsonb_array_elements_text(p_content -> 'tags')), '{}'),
      import_status = coalesce(nullif(p_content ->> 'import_status', '')::public.recipe_import_status, import_status)
    where id = target_id;

    delete from public.recipe_ingredients where recipe_id = target_id;
    delete from public.recipe_instructions where recipe_id = target_id;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_content -> 'ingredients', '[]'::jsonb))
  loop
    insert into public.recipe_ingredients (
      recipe_id, position, name, quantity, unit, preparation, original_text, is_ambiguous
    ) values (
      target_id,
      (item ->> 'position')::integer,
      trim(item ->> 'name'),
      nullif(item ->> 'quantity', '')::numeric,
      nullif(item ->> 'unit', ''),
      nullif(item ->> 'preparation', ''),
      nullif(item ->> 'original_text', ''),
      coalesce((item ->> 'is_ambiguous')::boolean, false)
    );
  end loop;

  for item in select value from jsonb_array_elements(coalesce(p_content -> 'instructions', '[]'::jsonb))
  loop
    insert into public.recipe_instructions (
      recipe_id, position, instruction, duration_minutes, original_text
    ) values (
      target_id,
      (item ->> 'position')::integer,
      trim(item ->> 'instruction'),
      nullif(item ->> 'duration_minutes', '')::integer,
      nullif(item ->> 'original_text', '')
    );
  end loop;

  insert into public.recipe_private_notes (recipe_id, owner_id, notes)
  values (target_id, auth.uid(), coalesce(p_content ->> 'notes', ''))
  on conflict (recipe_id) do update set notes = excluded.notes;

  return target_id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_private_notes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_instructions enable row level security;
alter table public.recipe_collections enable row level security;
alter table public.recipe_collection_items enable row level security;
alter table public.recipe_favorites enable row level security;
alter table public.recipe_import_jobs enable row level security;
alter table public.recipe_source_metadata enable row level security;

create policy "profiles_select_owner" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles_update_owner" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "recipes_select_owner_or_public" on public.recipes
  for select to anon, authenticated
  using (owner_id = (select auth.uid()) or visibility = 'published');
create policy "recipes_insert_owner_draft" on public.recipes
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and visibility = 'draft' and published_at is null);
create policy "recipes_update_owner" on public.recipes
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "recipes_delete_owner" on public.recipes
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "recipe_private_notes_owner_all" on public.recipe_private_notes
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid()))
  );

create policy "ingredients_select_visible_recipe" on public.recipe_ingredients
  for select to anon, authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and (r.owner_id = (select auth.uid()) or r.visibility = 'published')
  ));
create policy "ingredients_manage_owner_recipe" on public.recipe_ingredients
  for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())));

create policy "instructions_select_visible_recipe" on public.recipe_instructions
  for select to anon, authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and (r.owner_id = (select auth.uid()) or r.visibility = 'published')
  ));
create policy "instructions_manage_owner_recipe" on public.recipe_instructions
  for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())));

create policy "collections_owner_all" on public.recipe_collections
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "collection_items_read_owner_collection" on public.recipe_collection_items
  for select to authenticated
  using (exists (
    select 1 from public.recipe_collections c
    where c.id = collection_id and c.owner_id = (select auth.uid())
  ));
create policy "collection_items_manage_owner_collection" on public.recipe_collection_items
  for all to authenticated
  using (exists (
    select 1 from public.recipe_collections c
    where c.id = collection_id and c.owner_id = (select auth.uid())
  ))
  with check (
    exists (select 1 from public.recipe_collections c where c.id = collection_id and c.owner_id = (select auth.uid()))
    and exists (select 1 from public.recipes r where r.id = recipe_id and (r.owner_id = (select auth.uid()) or r.visibility = 'published'))
  );

create policy "favorites_owner_all" on public.recipe_favorites
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_id and (r.owner_id = (select auth.uid()) or r.visibility = 'published')
    )
  );

create policy "import_jobs_select_owner" on public.recipe_import_jobs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "import_jobs_insert_owner" on public.recipe_import_jobs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "import_jobs_update_owner" on public.recipe_import_jobs
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "source_metadata_select_visible_recipe" on public.recipe_source_metadata
  for select to anon, authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_id and (r.owner_id = (select auth.uid()) or r.visibility = 'published')
  ));
create policy "source_metadata_manage_owner_recipe" on public.recipe_source_metadata
  for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = (select auth.uid())));

revoke all on public.profiles, public.recipes, public.recipe_private_notes, public.recipe_ingredients,
  public.recipe_instructions, public.recipe_collections, public.recipe_collection_items,
  public.recipe_favorites, public.recipe_import_jobs, public.recipe_source_metadata
  from anon, authenticated;

grant select on public.recipes, public.recipe_ingredients, public.recipe_instructions,
  public.recipe_source_metadata to anon, authenticated;
grant select on public.recipe_private_notes to authenticated;
grant select, insert, update, delete on public.recipe_collections,
  public.recipe_collection_items, public.recipe_favorites
  to authenticated;
grant select on public.recipe_import_jobs to authenticated;
grant insert (user_id, source_url, status) on public.recipe_import_jobs to authenticated;
grant update (recipe_id, status, error_code, error_message, evidence, finished_at)
  on public.recipe_import_jobs to authenticated;
grant select on public.profiles to authenticated;
grant insert, delete on public.recipe_ingredients, public.recipe_instructions to authenticated;
grant insert, delete on public.recipe_source_metadata to authenticated;
grant insert on public.recipes to authenticated;
grant delete on public.recipes to authenticated;
grant update (
  title, description, image_path, prep_time_minutes, cook_time_minutes, total_time_minutes,
  servings, difficulty, cuisine, category, dietary_labels, tags, import_status
) on public.recipes to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
grant update (name, description) on public.recipe_collections to authenticated;
grant update (source_url, canonical_url, source_platform, source_title, creator_name, attribution)
  on public.recipe_source_metadata to authenticated;

revoke all on function public.publish_recipe(uuid) from public;
revoke all on function public.unpublish_recipe(uuid) from public;
revoke all on function public.save_recipe_content(uuid, jsonb) from public;
revoke all on function public.enforce_recipe_import_job_quota() from public, anon, authenticated;
revoke all on function public.validate_recipe_import_job_update() from public, anon, authenticated;
grant execute on function public.publish_recipe(uuid) to authenticated;
grant execute on function public.unpublish_recipe(uuid) to authenticated;
grant execute on function public.save_recipe_content(uuid, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-images', 'recipe-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy "recipe_images_read_owner_or_published" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'recipe-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.recipes r
        where r.id::text = (storage.foldername(name))[2]
          and r.image_path = name and r.visibility = 'published'
      )
    )
  );
create policy "recipe_images_insert_owner" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "recipe_images_update_owner" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "recipe_images_delete_owner" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'recipe-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
