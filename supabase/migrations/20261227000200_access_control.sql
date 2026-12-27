-- Phase 1: authorization helpers, integrity triggers, grants and RLS policies.

-- ---------------------------------------------------------------------------
-- Authorization helpers. SECURITY DEFINER so that a policy on clinic_members
-- can consult clinic_members without recursing into itself.
-- ---------------------------------------------------------------------------
create function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = (select auth.uid()) and a.status = 'active'
  );
$$;

create function private.is_active_member(p_clinic_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    where m.clinic_id = p_clinic_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create function private.is_owner(p_clinic_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    join public.roles r on r.id = m.role_id
    where m.clinic_id = p_clinic_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and r.is_system_role and r.key = 'clinic_owner'
  );
$$;

-- False when the clinic is suspended or its subscription has lapsed.
create function private.clinic_is_writable(p_clinic_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinics c
    join public.subscriptions s on s.clinic_id = c.id
    where c.id = p_clinic_id
      and c.status = 'active'
      and s.status in ('trialing', 'active', 'past_due')
      and s.expires_at > now()
  );
$$;

-- What the member has been given, ignoring subscription state. Deny wins.
create function private.holds_permission(p_clinic_id uuid, p_key text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.clinic_members m
    join public.permissions p on p.key = p_key
    left join public.member_permissions mp on mp.member_id = m.id and mp.permission_id = p.id
    where m.clinic_id = p_clinic_id
      and m.user_id = (select auth.uid())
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

-- What the member can do right now. Policies and functions use this one.
create function private.has_permission(p_clinic_id uuid, p_key text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.holds_permission(p_clinic_id, p_key)
    and exists (
      select 1 from public.permissions p
      where p.key = p_key
        and (not p.requires_active_subscription or private.clinic_is_writable(p_clinic_id))
    );
$$;

create function private.require_permission(p_clinic_id uuid, p_key text)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.has_permission(p_clinic_id, p_key) then
    return;
  end if;
  if private.holds_permission(p_clinic_id, p_key) then
    raise exception 'CLINIC_READ_ONLY' using errcode = 'P0001';
  end if;
  raise exception 'FORBIDDEN' using errcode = '42501';
end $$;

-- Staff managers can see the profiles of people in their own clinics.
create function private.manages_user(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members m
    where m.user_id = p_user_id and private.has_permission(m.clinic_id, 'staff.manage')
  );
$$;

create function private.can_read_role(p_role_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.roles r
    where r.id = p_role_id and (r.clinic_id is null or private.is_active_member(r.clinic_id))
  );
$$;

create function private.write_audit(
  p_clinic_id uuid, p_action text, p_resource_type text, p_resource_id uuid,
  p_metadata jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = ''
as $$
  insert into public.audit_logs (clinic_id, actor_id, action, resource_type, resource_id, metadata)
  values (p_clinic_id, (select auth.uid()), p_action, p_resource_type, p_resource_id, p_metadata);
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create function private.prevent_clinic_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.clinic_id is distinct from old.clinic_id then
    raise exception 'clinic_id cannot be changed' using errcode = '23514';
  end if;
  return new;
end $$;

create function private.reject_change()
returns trigger language plpgsql set search_path = ''
as $$ begin raise exception '% is append-only', tg_table_name using errcode = '42501'; end $$;

-- A role used by a clinic must be a system role or belong to that clinic.
create function private.check_role_tenant()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.roles r
    where r.id = new.role_id and (r.clinic_id is null or r.clinic_id = new.clinic_id)
  ) then
    raise exception 'role belongs to another clinic' using errcode = '23503';
  end if;
  return new;
end $$;

create function private.protect_last_owner()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_owner_role uuid;
begin
  select id into v_owner_role from public.roles where is_system_role and key = 'clinic_owner';
  if old.role_id = v_owner_role and old.status = 'active'
     and (tg_op = 'DELETE' or new.role_id <> v_owner_role or new.status <> 'active') then
    -- Serialise, so two owners cannot remove each other at the same moment.
    perform 1 from public.clinics where id = old.clinic_id for update;
    if not exists (
      select 1 from public.clinic_members m
      where m.clinic_id = old.clinic_id and m.id <> old.id
        and m.role_id = v_owner_role and m.status = 'active'
    ) then
      raise exception 'LAST_OWNER' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Records which fields changed, never their values.
create function private.audit_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_fields jsonb; v_clinic uuid;
begin
  select coalesce(jsonb_agg(n.key order by n.key), '[]'::jsonb) into v_fields
  from jsonb_each(to_jsonb(new)) n
  where n.key <> 'updated_at' and n.value is distinct from to_jsonb(old) -> n.key;
  if v_fields = '[]'::jsonb then return null; end if;
  v_clinic := case when tg_table_name = 'clinics' then (to_jsonb(new) ->> 'id')::uuid
                   else (to_jsonb(new) ->> 'clinic_id')::uuid end;
  perform private.write_audit(v_clinic, tg_table_name || '.updated', tg_table_name,
    (to_jsonb(new) ->> 'id')::uuid, jsonb_build_object('fields', v_fields));
  return null;
end $$;

do $$
declare t text;
begin
  for t in select c.table_name from information_schema.columns c
           where c.table_schema = 'public' and c.column_name = 'updated_at' loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function private.set_updated_at()', t);
  end loop;
  foreach t in array array['clinic_locations', 'clinic_specialties', 'roles', 'clinic_members',
                           'member_permissions', 'doctor_profiles', 'clinic_invitations', 'subscriptions'] loop
    execute format('create trigger prevent_clinic_change before update on public.%I
                    for each row execute function private.prevent_clinic_change()', t);
  end loop;
  foreach t in array array['audit_logs', 'security_events', 'subscription_events'] loop
    execute format('create trigger append_only before update or delete on public.%I
                    for each row execute function private.reject_change()', t);
    execute format('create trigger append_only_truncate before truncate on public.%I
                    for each statement execute function private.reject_change()', t);
  end loop;
  foreach t in array array['clinics', 'clinic_locations', 'clinic_specialties', 'doctor_profiles'] loop
    execute format('create trigger audit_update after update on public.%I
                    for each row execute function private.audit_update()', t);
  end loop;
end $$;

create trigger check_role_tenant before insert or update of role_id on public.clinic_members
  for each row execute function private.check_role_tenant();
create trigger check_role_tenant before insert or update of role_id on public.clinic_invitations
  for each row execute function private.check_role_tenant();
create trigger protect_last_owner before update or delete on public.clinic_members
  for each row execute function private.protect_last_owner();

-- Keep profiles in step with Supabase Auth.
create function private.sync_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), lower(new.email))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
create trigger sync_profile after insert or update of email on auth.users
  for each row execute function private.sync_profile();

-- ---------------------------------------------------------------------------
-- Grants and policies. Tables not mentioned here (rate_limits, clinic_counters)
-- are deliberately unreachable through the API.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function
  private.is_platform_admin(), private.is_active_member(uuid),
  private.has_permission(uuid, text), private.manages_user(uuid), private.can_read_role(uuid)
to authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_path) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.manages_user(id)));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.platform_admins to authenticated;
create policy platform_admins_select on public.platform_admins for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_platform_admin()));

grant select on public.clinics to authenticated;
grant update (name, email, phone, address, city, province, timezone, logo_path, is_public)
  on public.clinics to authenticated;
create policy clinics_select on public.clinics for select to authenticated
  using ((select private.is_active_member(id)) or (select private.is_platform_admin()));
create policy clinics_update on public.clinics for update to authenticated
  using ((select private.has_permission(id, 'clinic.settings.manage')))
  with check ((select private.has_permission(id, 'clinic.settings.manage')));

grant select on public.clinic_locations to authenticated;
grant insert (clinic_id, name, address, phone, active) on public.clinic_locations to authenticated;
grant update (name, address, phone, active) on public.clinic_locations to authenticated;
create policy clinic_locations_select on public.clinic_locations for select to authenticated
  using ((select private.is_active_member(clinic_id)));
create policy clinic_locations_insert on public.clinic_locations for insert to authenticated
  with check ((select private.has_permission(clinic_id, 'clinic.settings.manage')));
create policy clinic_locations_update on public.clinic_locations for update to authenticated
  using ((select private.has_permission(clinic_id, 'clinic.settings.manage')))
  with check ((select private.has_permission(clinic_id, 'clinic.settings.manage')));

grant select on public.medical_specialties, public.permissions, public.subscription_plans to authenticated;
create policy medical_specialties_select on public.medical_specialties for select to authenticated using (true);
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy subscription_plans_select on public.subscription_plans for select to authenticated using (true);

grant select on public.clinic_specialties to authenticated;
grant insert (clinic_id, specialty_id, active) on public.clinic_specialties to authenticated;
grant update (active) on public.clinic_specialties to authenticated;
create policy clinic_specialties_select on public.clinic_specialties for select to authenticated
  using ((select private.is_active_member(clinic_id)));
create policy clinic_specialties_insert on public.clinic_specialties for insert to authenticated
  with check ((select private.has_permission(clinic_id, 'clinic.settings.manage')));
create policy clinic_specialties_update on public.clinic_specialties for update to authenticated
  using ((select private.has_permission(clinic_id, 'clinic.settings.manage')))
  with check ((select private.has_permission(clinic_id, 'clinic.settings.manage')));

grant select on public.roles, public.role_permissions to authenticated;
create policy roles_select on public.roles for select to authenticated
  using (clinic_id is null or (select private.is_active_member(clinic_id)));
create policy role_permissions_select on public.role_permissions for select to authenticated
  using ((select private.can_read_role(role_id)));

grant select on public.clinic_members, public.member_permissions to authenticated;
create policy clinic_members_select on public.clinic_members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_permission(clinic_id, 'staff.manage')));
create policy member_permissions_select on public.member_permissions for select to authenticated
  using ((select private.has_permission(clinic_id, 'staff.manage')));

grant select on public.doctor_profiles to authenticated;
grant update (specialty_id, registration_number, qualifications, is_public, active)
  on public.doctor_profiles to authenticated;
create policy doctor_profiles_select on public.doctor_profiles for select to authenticated
  using ((select private.is_active_member(clinic_id)));
create policy doctor_profiles_update on public.doctor_profiles for update to authenticated
  using ((select private.has_permission(clinic_id, 'staff.manage')))
  with check ((select private.has_permission(clinic_id, 'staff.manage')));

-- token_hash is not granted.
grant select (id, clinic_id, email, role_id, invited_by, expires_at, accepted_at, revoked_at, created_at)
  on public.clinic_invitations to authenticated;
create policy clinic_invitations_select on public.clinic_invitations for select to authenticated
  using ((select private.has_permission(clinic_id, 'staff.manage')));

grant select on public.subscriptions, public.subscription_events to authenticated;
create policy subscriptions_select on public.subscriptions for select to authenticated
  using ((select private.is_active_member(clinic_id)) or (select private.is_platform_admin()));
create policy subscription_events_select on public.subscription_events for select to authenticated
  using ((select private.has_permission(clinic_id, 'clinic.settings.manage'))
         or (select private.is_platform_admin()));

-- Platform admins see platform events, not what happens inside a clinic.
grant select on public.audit_logs to authenticated;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select private.has_permission(clinic_id, 'audit.read'))
         or ((clinic_id is null or action like 'platform.%') and (select private.is_platform_admin())));

grant select on public.security_events to authenticated;
create policy security_events_select on public.security_events for select to authenticated
  using ((select private.is_platform_admin()));
