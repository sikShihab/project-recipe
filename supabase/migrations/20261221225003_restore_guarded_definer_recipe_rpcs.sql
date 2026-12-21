-- These RPCs intentionally encapsulate writes that authenticated users do not
-- receive directly on the underlying tables. Keep SECURITY DEFINER with fixed
-- search_path and strict auth.uid()/owner checks inside each function.
alter function public.publish_recipe(uuid) security definer;
alter function public.unpublish_recipe(uuid) security definer;
alter function public.save_recipe_content(uuid, jsonb) security definer;
