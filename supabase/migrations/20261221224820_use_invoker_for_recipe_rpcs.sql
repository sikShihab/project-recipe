-- These functions are safe under the existing owner-scoped table grants and RLS policies.
-- Running them as the caller avoids unnecessary SECURITY DEFINER privilege elevation.
alter function public.publish_recipe(uuid) security invoker;
alter function public.unpublish_recipe(uuid) security invoker;
alter function public.save_recipe_content(uuid, jsonb) security invoker;
