-- Phase 1: enforce two-step sign-in in the database, so that a password alone
-- is not enough even when the Data API is called directly.

-- The caller, or null if they have an authenticator but have not used it in
-- this session. Every authorization helper below starts from this.
create function private.current_user_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select auth.uid()
  where coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     or not exists (
       select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'
     );
$$;

-- Platform administrators must always have completed the second step.
create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' and exists (
    select 1 from public.platform_admins a
    where a.user_id = (select auth.uid()) and a.status = 'active'
  );
$$;

create or replace function private.is_active_member(p_clinic_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    where m.clinic_id = p_clinic_id
      and m.user_id = (select private.current_user_id())
      and m.status = 'active'
  );
$$;

create or replace function private.is_owner(p_clinic_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    join public.roles r on r.id = m.role_id
    where m.clinic_id = p_clinic_id
      and m.user_id = (select private.current_user_id())
      and m.status = 'active'
      and r.is_system_role and r.key = 'clinic_owner'
  );
$$;

create or replace function private.holds_permission(p_clinic_id uuid, p_key text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.clinic_members m
    join public.permissions p on p.key = p_key
    left join public.member_permissions mp on mp.member_id = m.id and mp.permission_id = p.id
    where m.clinic_id = p_clinic_id
      and m.user_id = (select private.current_user_id())
      and m.status = 'active'
      and case
        when mp.effect is not null then mp.effect = 'grant'
        else exists (
          select 1 from public.role_permissions rp
          where rp.role_id = m.role_id and rp.permission_id = p.id
        )
      end
  );
$$;

-- Used by create_clinic and by every invitation function.
create or replace function private.confirmed_email()
returns text language sql stable security definer set search_path = ''
as $$
  select lower(u.email) from auth.users u
  where u.id = (select private.current_user_id()) and u.email_confirmed_at is not null;
$$;

create or replace function public.get_my_access(p_clinic_id uuid)
returns table (role_key text, role_name text, is_doctor boolean, is_writable boolean, permission_keys text[])
language sql stable security definer set search_path = ''
as $$
  select r.key, r.name,
    exists (select 1 from public.doctor_profiles d
            where d.clinic_id = m.clinic_id and d.user_id = m.user_id and d.active),
    private.clinic_is_writable(m.clinic_id),
    array(select p.key from public.permissions p
          where private.has_permission(m.clinic_id, p.key) order by p.key)
  from public.clinic_members m join public.roles r on r.id = m.role_id
  where m.clinic_id = p_clinic_id and m.user_id = (select private.current_user_id()) and m.status = 'active';
$$;

revoke execute on function private.current_user_id() from public, anon, authenticated;
