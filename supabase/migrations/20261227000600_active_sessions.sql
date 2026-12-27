-- Phase 1: make sign-out immediate in the database, and list signed-in devices.

-- Fail here, before changing anything, if this role cannot read sessions.
do $$ begin perform 1 from auth.sessions limit 1; end $$;

-- An access token stays valid until it expires, even after signing out. Checking
-- that its session still exists closes that gap for every permission check.
create or replace function private.current_user_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select auth.uid()
  where exists (
      select 1 from auth.sessions s
      where s.id::text = auth.jwt() ->> 'session_id' and s.user_id = auth.uid()
    )
    and (
      coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'
      )
    );
$$;

create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (
    select 1 from public.platform_admins a
    where a.user_id = (select private.current_user_id()) and a.status = 'active'
  );
$$;

create function public.list_my_sessions()
returns table (id uuid, signed_in_at timestamptz, user_agent text, is_current boolean)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.created_at, s.user_agent, s.id::text = auth.jwt() ->> 'session_id'
  from auth.sessions s
  where s.user_id = (select private.current_user_id())
    and (s.not_after is null or s.not_after > now())
  order by 4 desc, s.created_at desc
  limit 50;
$$;
revoke execute on function public.list_my_sessions() from public, anon, authenticated;
grant execute on function public.list_my_sessions() to authenticated;
