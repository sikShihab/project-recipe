-- Keep public reads separate from owner writes so SELECT policies do not overlap.
drop policy if exists collection_items_manage_owner_collection on public.recipe_collection_items;
create policy collection_items_insert_owner_collection on public.recipe_collection_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.recipe_collections c
      where c.id = recipe_collection_items.collection_id
        and c.owner_id = (select auth.uid())
    )
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_collection_items.recipe_id
        and (r.owner_id = (select auth.uid()) or r.visibility = 'published')
    )
  );
create policy collection_items_update_owner_collection on public.recipe_collection_items
  for update to authenticated
  using (
    exists (
      select 1 from public.recipe_collections c
      where c.id = recipe_collection_items.collection_id
        and c.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.recipe_collections c
      where c.id = recipe_collection_items.collection_id
        and c.owner_id = (select auth.uid())
    )
    and exists (
      select 1 from public.recipes r
      where r.id = recipe_collection_items.recipe_id
        and (r.owner_id = (select auth.uid()) or r.visibility = 'published')
    )
  );
create policy collection_items_delete_owner_collection on public.recipe_collection_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.recipe_collections c
      where c.id = recipe_collection_items.collection_id
        and c.owner_id = (select auth.uid())
    )
  );

drop policy if exists ingredients_manage_owner_recipe on public.recipe_ingredients;
create policy ingredients_insert_owner_recipe on public.recipe_ingredients
  for insert to authenticated
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_ingredients.recipe_id and r.owner_id = (select auth.uid())
  ));
create policy ingredients_update_owner_recipe on public.recipe_ingredients
  for update to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_ingredients.recipe_id and r.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_ingredients.recipe_id and r.owner_id = (select auth.uid())
  ));
create policy ingredients_delete_owner_recipe on public.recipe_ingredients
  for delete to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_ingredients.recipe_id and r.owner_id = (select auth.uid())
  ));

drop policy if exists instructions_manage_owner_recipe on public.recipe_instructions;
create policy instructions_insert_owner_recipe on public.recipe_instructions
  for insert to authenticated
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_instructions.recipe_id and r.owner_id = (select auth.uid())
  ));
create policy instructions_update_owner_recipe on public.recipe_instructions
  for update to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_instructions.recipe_id and r.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_instructions.recipe_id and r.owner_id = (select auth.uid())
  ));
create policy instructions_delete_owner_recipe on public.recipe_instructions
  for delete to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_instructions.recipe_id and r.owner_id = (select auth.uid())
  ));

drop policy if exists source_metadata_manage_owner_recipe on public.recipe_source_metadata;
create policy source_metadata_insert_owner_recipe on public.recipe_source_metadata
  for insert to authenticated
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_source_metadata.recipe_id and r.owner_id = (select auth.uid())
  ));
create policy source_metadata_update_owner_recipe on public.recipe_source_metadata
  for update to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_source_metadata.recipe_id and r.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.recipes r
    where r.id = recipe_source_metadata.recipe_id and r.owner_id = (select auth.uid())
  ));
create policy source_metadata_delete_owner_recipe on public.recipe_source_metadata
  for delete to authenticated
  using (exists (
    select 1 from public.recipes r
    where r.id = recipe_source_metadata.recipe_id and r.owner_id = (select auth.uid())
  ));

create index if not exists recipe_favorites_recipe_id_idx on public.recipe_favorites(recipe_id);
create index if not exists recipe_import_jobs_recipe_id_idx on public.recipe_import_jobs(recipe_id);
create index if not exists recipe_private_notes_owner_id_idx on public.recipe_private_notes(owner_id);
