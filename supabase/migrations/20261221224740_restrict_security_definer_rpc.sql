-- Restrict SECURITY DEFINER functions to the roles that need them.
-- Trigger/event-trigger functions are invoked by PostgreSQL triggers, not by client RPC calls.
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

-- These recipe operations are intentionally callable by authenticated users only.
revoke all on function public.publish_recipe(uuid) from public, anon;
revoke all on function public.unpublish_recipe(uuid) from public, anon;
revoke all on function public.save_recipe_content(uuid, jsonb) from public, anon;

grant execute on function public.publish_recipe(uuid) to authenticated;
grant execute on function public.unpublish_recipe(uuid) to authenticated;
grant execute on function public.save_recipe_content(uuid, jsonb) to authenticated;
