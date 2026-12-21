alter table public.recipe_source_metadata
  alter column source_url drop not null;

-- Private temporary storage for user-uploaded video imports.
-- Files are deleted by the video import route after analysis completes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recipe-video-imports',
  'recipe-video-imports',
  false,
  104857600,
  array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo', 'video/avi', 'video/x-flv']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 104857600,
  allowed_mime_types = array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo', 'video/avi', 'video/x-flv'];

create policy "recipe_video_imports_read_owner" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'recipe-video-imports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "recipe_video_imports_insert_owner" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'recipe-video-imports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) = 1
  );

create policy "recipe_video_imports_delete_owner" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'recipe-video-imports'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
