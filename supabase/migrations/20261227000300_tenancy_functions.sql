-- Phase 1: reference data and transactional workflows.
-- Functions raise stable codes (SLUG_TAKEN, FORBIDDEN, ...) that the app maps to messages.

insert into public.permissions (key, description, requires_active_subscription) values
  ('patients.read', 'View patient demographics', false),
  ('patients.create', 'Register patients', true),
  ('patients.update', 'Edit patients', true),
  ('appointments.read', 'View appointments', false),
  ('appointments.create', 'Book appointments', true),
  ('appointments.update', 'Reschedule, cancel and check in', true),
  ('queue.manage', 'Manage the waiting queue', true),
  ('consultations.read', 'View clinical records', false),
  ('consultations.create', 'Write clinical records', true),
  ('consultations.sign', 'Sign clinical notes', true),
  ('prescriptions.read', 'View prescriptions', false),
  ('prescriptions.create', 'Draft prescriptions', true),
  ('prescriptions.sign', 'Sign prescriptions', true),
  ('documents.read', 'View patient documents', false),
  ('documents.create', 'Upload patient documents', true),
  ('invoices.read', 'View invoices and payments', false),
  ('invoices.create', 'Create invoices', true),
  ('payments.record', 'Record payments', true),
  ('refunds.approve', 'Approve refunds', true),
  ('reports.read', 'View reports', false),
  ('services.manage', 'Manage services and fees', true),
  ('availability.manage', 'Manage every doctor''s schedule', true),
  ('availability.manage_own', 'Manage own schedule', true),
  ('templates.manage', 'Manage clinical templates', true),
  ('clinic.settings.manage', 'Manage clinic settings', true),
  -- Removing someone's access must keep working after a subscription lapses.
  ('staff.manage', 'Manage staff and roles', false),
  ('audit.read', 'View the audit log', false);

insert into public.roles (key, name, is_system_role) values
  ('clinic_owner', 'Clinic owner', true),
  ('doctor', 'Doctor', true),
  ('receptionist', 'Receptionist', true),
  ('billing_staff', 'Billing staff', true);

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on
  -- Signing also needs a doctor profile, which is checked when signing.
  r.key = 'clinic_owner'
  or (r.key = 'doctor' and p.key in (
    'patients.read', 'patients.create', 'patients.update',
    'appointments.read', 'appointments.create', 'appointments.update', 'queue.manage',
    'consultations.read', 'consultations.create', 'consultations.sign',
    'prescriptions.read', 'prescriptions.create', 'prescriptions.sign',
    'documents.read', 'documents.create', 'availability.manage_own', 'templates.manage'))
  or (r.key = 'receptionist' and p.key in (
    'patients.read', 'patients.create', 'patients.update',
    'appointments.read', 'appointments.create', 'appointments.update', 'queue.manage',
    'invoices.read', 'invoices.create', 'payments.record'))
  or (r.key = 'billing_staff' and p.key in (
    'patients.read', 'appointments.read',
    'invoices.read', 'invoices.create', 'payments.record', 'reports.read'))
where r.is_system_role;

insert into public.medical_specialties (code, name) values
  ('general_medicine', 'General medicine'), ('dentistry', 'Dentistry'),
  ('dermatology', 'Dermatology'), ('gynecology', 'Gynecology'),
  ('pediatrics', 'Pediatrics'), ('cardiology', 'Cardiology'),
  ('ophthalmology', 'Ophthalmology'), ('physiotherapy', 'Physiotherapy'),
  ('orthopedics', 'Orthopedics'), ('psychiatry', 'Psychiatry'),
  ('ent', 'ENT'), ('neurology', 'Neurology'), ('other', 'Other');

-- Paid plans wait for real prices (open question Q16). The trial length is a
-- placeholder that can be changed here without touching code.
insert into public.subscription_plans (key, name, price_minor, billing_interval, trial_days)
values ('trial', 'Trial', 0, 'trial', 14);

-- ---------------------------------------------------------------------------
create function private.confirmed_email()
returns text language sql stable security definer set search_path = ''
as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;

create function private.ensure_doctor_profile(p_clinic_id uuid, p_user_id uuid, p_role_id uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.doctor_profiles (clinic_id, user_id)
  select p_clinic_id, p_user_id from public.roles r
  where r.id = p_role_id and r.is_system_role and r.key = 'doctor'
  on conflict (clinic_id, user_id) do nothing;
$$;

-- Nobody can hand out more access than they have; only owners can make owners.
create function private.require_assignable_role(p_clinic_id uuid, p_role_id uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
declare v_role public.roles;
begin
  select * into v_role from public.roles
  where id = p_role_id and (clinic_id is null or clinic_id = p_clinic_id);
  if not found then raise exception 'ROLE_NOT_FOUND' using errcode = 'P0001'; end if;
  if private.is_owner(p_clinic_id) then return; end if;
  if (v_role.is_system_role and v_role.key = 'clinic_owner') or exists (
    select 1 from public.role_permissions rp join public.permissions p on p.id = rp.permission_id
    where rp.role_id = p_role_id and not private.holds_permission(p_clinic_id, p.key)
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end $$;

-- Loads a member the caller may change: not themselves, and not an owner unless they are one.
create function private.require_manageable_member(p_clinic_id uuid, p_member_id uuid)
returns public.clinic_members language plpgsql security definer set search_path = ''
as $$
declare v_member public.clinic_members;
begin
  perform private.require_permission(p_clinic_id, 'staff.manage');
  select * into v_member from public.clinic_members
  where clinic_id = p_clinic_id and id = p_member_id for update;
  if not found then raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_member.user_id = (select auth.uid()) then
    raise exception 'CANNOT_CHANGE_SELF' using errcode = 'P0001';
  end if;
  if not private.is_owner(p_clinic_id) and exists (
    select 1 from public.roles r where r.id = v_member.role_id and r.is_system_role and r.key = 'clinic_owner'
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return v_member;
end $$;

-- ---------------------------------------------------------------------------
create function public.create_clinic(
  p_name text, p_slug text, p_phone text, p_city text, p_owner_is_doctor boolean
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_clinic uuid;
  v_subscription uuid;
  v_plan public.subscription_plans;
begin
  if v_user is null or private.confirmed_email() is null then
    raise exception 'EMAIL_NOT_CONFIRMED' using errcode = 'P0001';
  end if;
  select * into strict v_plan from public.subscription_plans where key = 'trial' and active;

  begin
    insert into public.clinics (name, slug, phone, city)
    values (btrim(p_name), p_slug, nullif(btrim(p_phone), ''), nullif(btrim(p_city), ''))
    returning id into v_clinic;
  exception when unique_violation then
    raise exception 'SLUG_TAKEN' using errcode = 'P0001';
  end;

  insert into public.clinic_members (clinic_id, user_id, role_id)
  select v_clinic, v_user, r.id from public.roles r where r.is_system_role and r.key = 'clinic_owner';
  if p_owner_is_doctor then
    insert into public.doctor_profiles (clinic_id, user_id) values (v_clinic, v_user);
  end if;
  insert into public.clinic_locations (clinic_id, name) values (v_clinic, 'Main clinic');
  insert into public.clinic_counters (clinic_id, kind)
  values (v_clinic, 'patient'), (v_clinic, 'invoice'), (v_clinic, 'prescription');

  insert into public.subscriptions (clinic_id, plan_id, status, expires_at)
  values (v_clinic, v_plan.id, 'trialing', now() + make_interval(days => v_plan.trial_days))
  returning id into v_subscription;
  insert into public.subscription_events (clinic_id, subscription_id, event_type, new_status, actor_id)
  values (v_clinic, v_subscription, 'trial_started', 'trialing', v_user);

  perform private.write_audit(v_clinic, 'clinic.created', 'clinics', v_clinic);
  return v_clinic;
end $$;

-- The app's view of the caller in one clinic. Returns no row for non-members.
create function public.get_my_access(p_clinic_id uuid)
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
  where m.clinic_id = p_clinic_id and m.user_id = (select auth.uid()) and m.status = 'active';
$$;

create function public.create_invitation(p_clinic_id uuid, p_email text, p_role_id uuid, p_token_hash text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_email text := lower(btrim(p_email));
begin
  perform private.require_permission(p_clinic_id, 'staff.manage');
  if not private.clinic_is_writable(p_clinic_id) then
    raise exception 'CLINIC_READ_ONLY' using errcode = 'P0001';
  end if;
  perform private.require_assignable_role(p_clinic_id, p_role_id);
  if exists (
    select 1 from public.clinic_members m join public.profiles p on p.id = m.user_id
    where m.clinic_id = p_clinic_id and p.email = v_email and m.status <> 'removed'
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;
  -- A new invitation replaces the open one, so an old link stops working.
  update public.clinic_invitations set revoked_at = now()
  where clinic_id = p_clinic_id and email = v_email and accepted_at is null and revoked_at is null;
  insert into public.clinic_invitations (clinic_id, email, role_id, token_hash, invited_by, expires_at)
  values (p_clinic_id, v_email, p_role_id, p_token_hash, (select auth.uid()), now() + interval '7 days')
  returning id into v_id;
  perform private.write_audit(p_clinic_id, 'invitation.created', 'clinic_invitations', v_id,
    jsonb_build_object('role_id', p_role_id));
  return v_id;
end $$;

create function public.revoke_invitation(p_clinic_id uuid, p_invitation_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'staff.manage');
  update public.clinic_invitations set revoked_at = now()
  where clinic_id = p_clinic_id and id = p_invitation_id and accepted_at is null and revoked_at is null;
  if not found then raise exception 'INVITATION_INVALID' using errcode = 'P0001'; end if;
  perform private.write_audit(p_clinic_id, 'invitation.revoked', 'clinic_invitations', p_invitation_id);
end $$;

-- An invitation works only for the invited, confirmed email address.
create function private.find_invitation(p_token text)
returns public.clinic_invitations language sql stable security definer set search_path = ''
as $$
  select i from public.clinic_invitations i
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and i.email = private.confirmed_email()
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
$$;

create function public.get_invitation(p_token text)
returns table (clinic_name text, role_name text)
language sql stable security definer set search_path = ''
as $$
  select c.name, r.name
  from private.find_invitation(p_token) i
  join public.clinics c on c.id = i.clinic_id
  join public.roles r on r.id = i.role_id;
$$;

create function public.accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_invite public.clinic_invitations; v_member uuid;
begin
  select * into v_invite from private.find_invitation(p_token);
  if v_invite.id is null then raise exception 'INVITATION_INVALID' using errcode = 'P0001'; end if;
  -- Claim it first: of two simultaneous attempts, only one updates the row.
  update public.clinic_invitations set accepted_at = now(), accepted_by = v_user
  where id = v_invite.id and accepted_at is null and revoked_at is null;
  if not found then raise exception 'INVITATION_INVALID' using errcode = 'P0001'; end if;

  insert into public.clinic_members (clinic_id, user_id, role_id)
  values (v_invite.clinic_id, v_user, v_invite.role_id)
  on conflict (clinic_id, user_id) do update
    set role_id = excluded.role_id, status = 'active', joined_at = now()
    where public.clinic_members.status = 'removed'
  returning id into v_member;
  if v_member is null then raise exception 'ALREADY_MEMBER' using errcode = 'P0001'; end if;
  -- Someone rejoining starts from the role alone, not from old exceptions.
  delete from public.member_permissions where member_id = v_member;
  perform private.ensure_doctor_profile(v_invite.clinic_id, v_user, v_invite.role_id);
  perform private.write_audit(v_invite.clinic_id, 'member.joined', 'clinic_members', v_member);
  return v_invite.clinic_id;
end $$;

create function public.update_member(p_clinic_id uuid, p_member_id uuid, p_role_id uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_member public.clinic_members;
begin
  v_member := private.require_manageable_member(p_clinic_id, p_member_id);
  if p_status not in ('active', 'suspended', 'removed') then
    raise exception 'INVALID_STATUS' using errcode = 'P0001';
  end if;
  -- Taking access away is always allowed; giving it is checked.
  if p_role_id <> v_member.role_id or (p_status = 'active' and v_member.status <> 'active') then
    perform private.require_assignable_role(p_clinic_id, p_role_id);
  end if;
  update public.clinic_members set role_id = p_role_id, status = p_status where id = p_member_id;
  perform private.ensure_doctor_profile(p_clinic_id, v_member.user_id, p_role_id);
  perform private.write_audit(p_clinic_id, 'member.updated', 'clinic_members', p_member_id,
    jsonb_build_object('old_role_id', v_member.role_id, 'new_role_id', p_role_id,
                       'old_status', v_member.status, 'new_status', p_status));
end $$;

-- p_effect: 'grant', 'deny', or null to fall back to the role.
create function public.set_member_permission(p_clinic_id uuid, p_member_id uuid, p_key text, p_effect text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_permission uuid;
begin
  perform private.require_manageable_member(p_clinic_id, p_member_id);
  select id into v_permission from public.permissions where key = p_key;
  if v_permission is null then raise exception 'PERMISSION_NOT_FOUND' using errcode = 'P0001'; end if;
  if p_effect is distinct from 'deny' and not private.holds_permission(p_clinic_id, p_key) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_effect is null then
    delete from public.member_permissions where member_id = p_member_id and permission_id = v_permission;
  else
    insert into public.member_permissions (clinic_id, member_id, permission_id, effect)
    values (p_clinic_id, p_member_id, v_permission, p_effect)
    on conflict (member_id, permission_id) do update set effect = excluded.effect;
  end if;
  perform private.write_audit(p_clinic_id, 'member.permission_changed', 'clinic_members', p_member_id,
    jsonb_build_object('permission', p_key, 'effect', p_effect));
end $$;

-- Creates a custom role (p_role_id null) or replaces one. System roles cannot be edited.
create function public.save_clinic_role(p_clinic_id uuid, p_role_id uuid, p_name text, p_permission_keys text[])
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_role uuid := p_role_id;
begin
  perform private.require_permission(p_clinic_id, 'staff.manage');
  if exists (select 1 from unnest(p_permission_keys) k
             where not private.holds_permission(p_clinic_id, k)) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_role is null then
    insert into public.roles (clinic_id, key, name)
    values (p_clinic_id, 'custom_' || replace(gen_random_uuid()::text, '-', ''), btrim(p_name))
    returning id into v_role;
  else
    -- A non-owner cannot edit a role that carries more access than they have,
    -- nor the role they hold themselves.
    perform private.require_assignable_role(p_clinic_id, v_role);
    if not private.is_owner(p_clinic_id) and exists (
      select 1 from public.clinic_members m
      where m.clinic_id = p_clinic_id and m.user_id = (select auth.uid()) and m.role_id = v_role
    ) then
      raise exception 'CANNOT_CHANGE_SELF' using errcode = 'P0001';
    end if;
    update public.roles set name = btrim(p_name)
    where id = v_role and clinic_id = p_clinic_id and not is_system_role;
    if not found then raise exception 'ROLE_NOT_FOUND' using errcode = 'P0001'; end if;
    delete from public.role_permissions where role_id = v_role;
  end if;
  insert into public.role_permissions (role_id, permission_id)
  select v_role, p.id from public.permissions p where p.key = any (p_permission_keys);
  perform private.write_audit(p_clinic_id, 'role.saved', 'roles', v_role,
    jsonb_build_object('permissions', to_jsonb(p_permission_keys)));
  return v_role;
end $$;

-- ---------------------------------------------------------------------------
-- Platform administration
-- ---------------------------------------------------------------------------
create function private.require_platform_admin(p_reason text)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_platform_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'REASON_REQUIRED' using errcode = 'P0001';
  end if;
end $$;

create function public.platform_set_clinic_status(p_clinic_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_platform_admin(p_reason);
  if p_status not in ('active', 'suspended') then raise exception 'INVALID_STATUS' using errcode = 'P0001'; end if;
  update public.clinics set status = p_status where id = p_clinic_id;
  if not found then raise exception 'CLINIC_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.write_audit(p_clinic_id, 'platform.clinic_status_changed', 'clinics', p_clinic_id,
    jsonb_build_object('status', p_status, 'reason', btrim(p_reason)));
end $$;

create function public.platform_extend_subscription(p_clinic_id uuid, p_expires_at timestamptz, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_sub public.subscriptions;
begin
  perform private.require_platform_admin(p_reason);
  if p_expires_at is null or p_expires_at <= now() then
    raise exception 'INVALID_DATE' using errcode = 'P0001';
  end if;
  select * into v_sub from public.subscriptions
  where clinic_id = p_clinic_id and status <> 'cancelled' for update;
  if not found then raise exception 'SUBSCRIPTION_NOT_FOUND' using errcode = 'P0001'; end if;
  update public.subscriptions set expires_at = p_expires_at,
    status = case when v_sub.status = 'trialing' then 'trialing' else 'active' end
  where id = v_sub.id;
  insert into public.subscription_events
    (clinic_id, subscription_id, event_type, old_status, new_status, actor_id, reason)
  select p_clinic_id, s.id, 'extended', v_sub.status, s.status, (select auth.uid()), btrim(p_reason)
  from public.subscriptions s where s.id = v_sub.id;
  perform private.write_audit(p_clinic_id, 'platform.subscription_extended', 'subscriptions', v_sub.id,
    jsonb_build_object('expires_at', p_expires_at, 'reason', btrim(p_reason)));
end $$;

-- ---------------------------------------------------------------------------
-- Rate limiting: fixed window, called only by the server's service role.
-- ---------------------------------------------------------------------------
create function public.consume_rate_limit(p_key_hash text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
        v_count integer;
begin
  insert into public.rate_limits as r (key_hash, window_start) values (p_key_hash, v_window)
  on conflict (key_hash, window_start) do update set request_count = r.request_count + 1
  returning r.request_count into v_count;
  if v_count = 1 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  if v_count = p_limit + 1 then
    insert into public.security_events (event_type, metadata)
    values ('rate_limit_exceeded', jsonb_build_object('key_hash', p_key_hash));
  end if;
  return v_count <= p_limit;
end $$;

-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.create_clinic(text, text, text, text, boolean),
  public.get_my_access(uuid),
  public.create_invitation(uuid, text, uuid, text),
  public.revoke_invitation(uuid, uuid),
  public.get_invitation(text),
  public.accept_invitation(text),
  public.update_member(uuid, uuid, uuid, text),
  public.set_member_permission(uuid, uuid, text, text),
  public.save_clinic_role(uuid, uuid, text, text[]),
  public.platform_set_clinic_status(uuid, text, text),
  public.platform_extend_subscription(uuid, timestamptz, text)
to authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
