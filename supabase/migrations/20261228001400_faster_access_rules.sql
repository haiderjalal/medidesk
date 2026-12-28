-- Speed only: who may read what does not change, and the app also works without this file.
--
-- The first access rules asked "may this person read this row?" once for every row, so a log
-- with 20,000 entries meant 20,000 permission checks. These ask "which clinics may this person
-- read?" once per query, as the rules for patients and appointments already do.

create function private.my_clinics()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select m.clinic_id from public.clinic_members m
  where m.user_id = (select private.current_user_id()) and m.status = 'active';
$$;

create function private.readable_roles()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select r.id from public.roles r
  where r.clinic_id is null or r.clinic_id in (select private.my_clinics());
$$;

-- Includes people who have left, so that their name stays readable in the staff pages and logs.
create function private.managed_users()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select m.user_id from public.clinic_members m
  where m.clinic_id in (select private.clinics_with_permission('staff.manage'));
$$;

revoke execute on function private.my_clinics(), private.readable_roles(), private.managed_users() from public, anon;
grant execute on function private.my_clinics(), private.readable_roles(), private.managed_users() to authenticated;

alter policy profiles_select on public.profiles
  using (id = (select auth.uid()) or id in (select private.managed_users()));
alter policy clinics_select on public.clinics
  using (id in (select private.my_clinics()) or (select private.is_platform_admin()));
alter policy roles_select on public.roles
  using (clinic_id is null or clinic_id in (select private.my_clinics()));
alter policy role_permissions_select on public.role_permissions
  using (role_id in (select private.readable_roles()));
alter policy clinic_members_select on public.clinic_members
  using (user_id = (select auth.uid()) or clinic_id in (select private.clinics_with_permission('staff.manage')));
alter policy member_permissions_select on public.member_permissions
  using (clinic_id in (select private.clinics_with_permission('staff.manage')));
alter policy clinic_invitations_select on public.clinic_invitations
  using (clinic_id in (select private.clinics_with_permission('staff.manage')));
alter policy subscriptions_select on public.subscriptions
  using (clinic_id in (select private.my_clinics()) or (select private.is_platform_admin()));
alter policy subscription_events_select on public.subscription_events
  using (clinic_id in (select private.clinics_with_permission('clinic.settings.manage')) or (select private.is_platform_admin()));
alter policy audit_logs_select on public.audit_logs
  using (clinic_id in (select private.clinics_with_permission('audit.read'))
         or ((clinic_id is null or action like 'platform.%') and (select private.is_platform_admin())));

do $$
declare t text;
begin
  foreach t in array array['clinic_locations', 'clinic_specialties', 'doctor_profiles', 'services', 'doctor_services',
                           'doctor_availability', 'availability_exceptions'] loop
    execute format('alter policy %I on public.%I using (clinic_id in (select private.my_clinics()))', t || '_select', t);
  end loop;
end $$;
