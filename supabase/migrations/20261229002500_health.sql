-- Lets /api/health ask whether the database answers. It returns nothing about any clinic.
create function public.check_health()
returns boolean language sql stable set search_path = ''
as $$ select true; $$;
revoke execute on function public.check_health() from public, anon, authenticated;
grant execute on function public.check_health() to service_role;
