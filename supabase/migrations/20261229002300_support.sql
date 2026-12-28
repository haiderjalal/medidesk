-- Phase 7, part 4: support requests and approved support access.
--
-- Support access never includes patient data. After an owner approves, one
-- administrator can see settings, staff and counts for a limited time. Every
-- look is in the clinic's audit log, and an owner can end it at any moment.

create table public.support_requests (
  -- Chosen by the browser, so sending it twice opens one.
  id uuid primary key,
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  category text not null check (category in ('question', 'problem', 'subscription', 'other')),
  subject text not null check (char_length(btrim(subject)) between 3 and 150),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create index support_requests_status_idx on public.support_requests (status, updated_at desc);

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  request_id uuid not null,
  from_support boolean not null,
  author_id uuid not null default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  foreign key (clinic_id, request_id) references public.support_requests (clinic_id, id) on delete restrict
);
create index support_messages_request_idx on public.support_messages (clinic_id, request_id, created_at);

create table public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  -- Only this administrator, not all of them.
  admin_id uuid not null references public.platform_admins (user_id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  hours integer not null check (hours between 1 and 72),
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined', 'ended')),
  requested_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  expires_at timestamptz,
  ended_by uuid,
  ended_at timestamptz,
  check (status <> 'approved' or (decided_by is not null and decided_at is not null and expires_at is not null)),
  check ((status = 'ended') = (ended_at is not null)),
  check (expires_at is null or expires_at <= decided_at + interval '72 hours')
);
create index support_access_grants_clinic_idx on public.support_access_grants (clinic_id, requested_at desc);
create index support_access_grants_admin_idx on public.support_access_grants (admin_id);
create unique index support_access_grants_waiting_idx on public.support_access_grants (clinic_id, admin_id) where status = 'requested';

do $$
declare t text;
begin
  foreach t in array array['support_requests', 'support_messages', 'support_access_grants'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('create trigger prevent_clinic_change before update on public.%I for each row execute function private.prevent_clinic_change()', t);
  end loop;
end $$;
create trigger set_updated_at before update on public.support_requests for each row execute function private.set_updated_at();
create trigger append_only before update or delete on public.support_messages for each row execute function private.reject_change();

-- ---------------------------------------------------------------------------
-- The clinic's side. A lapsed clinic can still ask for help.
-- ---------------------------------------------------------------------------
create function private.require_support_contact(p_clinic_id uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (private.holds_permission(p_clinic_id, 'clinic.settings.manage') or private.holds_permission(p_clinic_id, 'staff.manage')) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end $$;

create function private.support_thread(p_request_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', r.id, 'clinic_id', r.clinic_id, 'clinic', c.name, 'category', r.category, 'subject', r.subject, 'status', r.status,
    'created_at', r.created_at, 'updated_at', r.updated_at, 'messages', (
      select jsonb_agg(jsonb_build_object('id', m.id, 'from_support', m.from_support, 'author', case when m.from_support then 'MediDesk support' else private.person_name(m.author_id) end,
        'body', m.body, 'created_at', m.created_at) order by m.created_at, m.id)
      from public.support_messages m where m.clinic_id = r.clinic_id and m.request_id = r.id))
  from public.support_requests r join public.clinics c on c.id = r.clinic_id where r.id = p_request_id;
$$;

create function public.create_support_request(p_clinic_id uuid, p_id uuid, p_category text, p_subject text, p_body text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_support_contact(p_clinic_id);
  perform pg_advisory_xact_lock(hashtextextended('support' || p_clinic_id::text, 0));
  if exists (select 1 from public.support_requests r where r.id = p_id and r.clinic_id = p_clinic_id) then return; end if;
  if (select count(*) from public.support_requests r where r.clinic_id = p_clinic_id and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  insert into public.support_requests (id, clinic_id, category, subject) values (p_id, p_clinic_id, p_category, btrim(p_subject));
  insert into public.support_messages (clinic_id, request_id, from_support, body) values (p_clinic_id, p_id, false, btrim(p_body));
  perform private.write_audit(p_clinic_id, 'support.requested', 'support_requests', p_id);
end $$;

create function public.list_support_requests(p_clinic_id uuid)
returns table (id uuid, category text, subject text, status text, created_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_support_contact(p_clinic_id);
  return query select r.id, r.category, r.subject, r.status, r.created_at, r.updated_at from public.support_requests r
  where r.clinic_id = p_clinic_id order by r.status = 'closed', r.updated_at desc, r.id limit 100;
end $$;

create function public.open_support_request(p_clinic_id uuid, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_support_contact(p_clinic_id);
  if not exists (select 1 from public.support_requests r where r.clinic_id = p_clinic_id and r.id = p_id) then return null; end if;
  return private.support_thread(p_id);
end $$;

-- Writing again reopens a closed request.
create function public.reply_support_request(p_clinic_id uuid, p_id uuid, p_body text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_support_contact(p_clinic_id);
  update public.support_requests set status = 'open' where clinic_id = p_clinic_id and id = p_id;
  if not found then raise exception 'SUPPORT_REQUEST_NOT_FOUND' using errcode = 'P0001'; end if;
  if (select count(*) from public.support_messages m where m.clinic_id = p_clinic_id and not m.from_support and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  insert into public.support_messages (clinic_id, request_id, from_support, body) values (p_clinic_id, p_id, false, btrim(p_body));
end $$;

create function public.close_support_request(p_clinic_id uuid, p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_support_contact(p_clinic_id);
  update public.support_requests set status = 'closed' where clinic_id = p_clinic_id and id = p_id;
  if not found then raise exception 'SUPPORT_REQUEST_NOT_FOUND' using errcode = 'P0001'; end if;
end $$;

-- 'requested' and still waiting, 'approved' and still running, or finished in some way.
create function private.grant_state(p_grant public.support_access_grants)
returns text language sql stable set search_path = ''
as $$
  select case
    when p_grant.status = 'approved' and p_grant.expires_at <= now() then 'expired'
    when p_grant.status = 'requested' and p_grant.requested_at <= now() - interval '7 days' then 'expired'
    else p_grant.status end;
$$;

create function public.list_support_access(p_clinic_id uuid)
returns table (id uuid, admin_name text, reason text, hours integer, state text, requested_at timestamptz, expires_at timestamptz, ended_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_support_contact(p_clinic_id);
  return query select g.id, private.person_name(g.admin_id), g.reason, g.hours, private.grant_state(g), g.requested_at, g.expires_at, g.ended_at
  from public.support_access_grants g where g.clinic_id = p_clinic_id order by g.requested_at desc, g.id limit 50;
end $$;

-- Only an owner decides, and only an owner's decision starts the clock.
create function public.decide_support_access(p_clinic_id uuid, p_grant_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_grant public.support_access_grants;
begin
  if not private.is_owner(p_clinic_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into v_grant from public.support_access_grants where clinic_id = p_clinic_id and id = p_grant_id for update;
  if not found or private.grant_state(v_grant) <> 'requested' then raise exception 'SUPPORT_ACCESS_NOT_OPEN' using errcode = 'P0001'; end if;
  update public.support_access_grants set status = case when p_approve then 'approved' else 'declined' end, decided_by = (select private.current_user_id()),
    decided_at = now(), expires_at = case when p_approve then now() + make_interval(hours => hours) end
  where id = p_grant_id;
  perform private.write_audit(p_clinic_id, case when p_approve then 'support.access_approved' else 'support.access_declined' end, 'support_access_grants', p_grant_id,
    jsonb_build_object('hours', v_grant.hours));
end $$;

create function private.end_grant(p_grant_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.support_access_grants g set status = 'ended', ended_at = now(), ended_by = (select private.current_user_id())
  where g.id = p_grant_id and private.grant_state(g) in ('requested', 'approved');
  if not found then raise exception 'SUPPORT_ACCESS_NOT_OPEN' using errcode = 'P0001'; end if;
end $$;

create function public.end_support_access(p_clinic_id uuid, p_grant_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_owner(p_clinic_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.support_access_grants g where g.clinic_id = p_clinic_id and g.id = p_grant_id) then
    raise exception 'SUPPORT_ACCESS_NOT_OPEN' using errcode = 'P0001';
  end if;
  perform private.end_grant(p_grant_id);
  perform private.write_audit(p_clinic_id, 'support.access_ended', 'support_access_grants', p_grant_id);
end $$;

-- ---------------------------------------------------------------------------
-- The administrator's side
-- ---------------------------------------------------------------------------
create function public.platform_list_support(p_open_only boolean, p_limit integer, p_offset integer)
returns table (id uuid, clinic_id uuid, clinic text, category text, subject text, status text, updated_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_platform_reader();
  return query select r.id, r.clinic_id, c.name, r.category, r.subject, r.status, r.updated_at, count(*) over ()
  from public.support_requests r join public.clinics c on c.id = r.clinic_id where not p_open_only or r.status = 'open'
  order by r.status <> 'open', r.updated_at desc, r.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create function public.platform_open_support(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$ begin perform private.require_platform_reader(); return private.support_thread(p_id); end $$;

create function public.platform_reply_support(p_id uuid, p_body text, p_close boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_clinic uuid;
begin
  perform private.require_platform_reader();
  update public.support_requests set status = case when p_close then 'closed' else 'answered' end where id = p_id returning clinic_id into v_clinic;
  if not found then raise exception 'SUPPORT_REQUEST_NOT_FOUND' using errcode = 'P0001'; end if;
  insert into public.support_messages (clinic_id, request_id, from_support, body) values (v_clinic, p_id, true, btrim(p_body));
  perform private.write_audit(v_clinic, 'platform.support_replied', 'support_requests', p_id);
end $$;

create function public.platform_request_access(p_clinic_id uuid, p_reason text, p_hours integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_admin uuid := (select private.current_user_id()); v_id uuid;
begin
  perform private.require_platform_admin(p_reason);
  -- One that nobody answered in time makes room for a new one.
  update public.support_access_grants g set status = 'ended', ended_at = now(), ended_by = v_admin
  where g.clinic_id = p_clinic_id and g.admin_id = v_admin and g.status = 'requested' and private.grant_state(g) = 'expired';
  begin
    insert into public.support_access_grants (clinic_id, admin_id, reason, hours) values (p_clinic_id, v_admin, btrim(p_reason), p_hours) returning id into v_id;
  exception when unique_violation then raise exception 'SUPPORT_ACCESS_WAITING' using errcode = 'P0001'; end;
  perform private.write_audit(p_clinic_id, 'platform.support_access_requested', 'support_access_grants', v_id, jsonb_build_object('hours', p_hours, 'reason', btrim(p_reason)));
end $$;

-- This administrator's latest request for a clinic.
create function public.platform_my_access(p_clinic_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_platform_reader();
  return (select jsonb_build_object('id', g.id, 'state', private.grant_state(g), 'reason', g.reason, 'hours', g.hours, 'requested_at', g.requested_at, 'expires_at', g.expires_at)
    from public.support_access_grants g where g.clinic_id = p_clinic_id and g.admin_id = (select private.current_user_id()) order by g.requested_at desc, g.id limit 1);
end $$;

create function public.platform_end_access(p_grant_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_clinic uuid;
begin
  perform private.require_platform_reader();
  select clinic_id into v_clinic from public.support_access_grants where id = p_grant_id and admin_id = (select private.current_user_id());
  if not found then raise exception 'SUPPORT_ACCESS_NOT_OPEN' using errcode = 'P0001'; end if;
  perform private.end_grant(p_grant_id);
  perform private.write_audit(v_clinic, 'platform.support_access_ended', 'support_access_grants', p_grant_id);
end $$;

-- Settings, staff and counts. Nothing here may ever name or describe a patient.
create function public.platform_view_clinic(p_clinic_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_admin uuid := (select private.current_user_id()); v_grant public.support_access_grants;
begin
  perform private.require_platform_reader();
  select * into v_grant from public.support_access_grants g
  where g.clinic_id = p_clinic_id and g.admin_id = v_admin and g.status = 'approved' and g.expires_at > now() order by g.expires_at desc limit 1;
  if not found then raise exception 'SUPPORT_ACCESS_REQUIRED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.audit_logs l where l.clinic_id = p_clinic_id and l.actor_id = v_admin and l.action = 'platform.support_viewed'
      and l.resource_id = v_grant.id and l.created_at > now() - interval '5 minutes') then
    perform private.write_audit(p_clinic_id, 'platform.support_viewed', 'support_access_grants', v_grant.id);
  end if;
  return (
    select jsonb_build_object('grant_id', v_grant.id, 'expires_at', v_grant.expires_at,
      'timezone', c.timezone, 'online_booking', c.online_booking, 'send_emails', c.send_emails,
      'locations', (select count(*) from public.clinic_locations l where l.clinic_id = c.id and l.active),
      'services', (select count(*) from public.services s where s.clinic_id = c.id and s.active),
      'limits', (select p.limits from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id where s.clinic_id = c.id and s.status <> 'cancelled'),
      'staff_count', private.count_staff(c.id), 'doctor_count', private.count_doctors(c.id),
      'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', private.person_name(m.user_id), 'email', u.email, 'role', r.name, 'status', m.status,
          'is_doctor', exists (select 1 from public.doctor_profiles d where d.clinic_id = m.clinic_id and d.user_id = m.user_id and d.active)) order by m.joined_at, m.id), '[]'::jsonb)
        from public.clinic_members m join public.profiles u on u.id = m.user_id join public.roles r on r.id = m.role_id where m.clinic_id = c.id and m.status <> 'removed'),
      'counts', jsonb_build_object(
        'patients', (select count(*) from public.patients x where x.clinic_id = c.id),
        'appointments_30_days', (select count(*) from public.appointments x where x.clinic_id = c.id and x.created_at > now() - interval '30 days'),
        'consultations_30_days', (select count(*) from public.consultations x where x.clinic_id = c.id and x.started_at > now() - interval '30 days'),
        'invoices_30_days', (select count(*) from public.invoices x where x.clinic_id = c.id and x.issued_at > now() - interval '30 days'),
        'documents', (select count(*) from public.documents x where x.clinic_id = c.id),
        'document_bytes', (select coalesce(sum(x.size_bytes), 0) from public.documents x where x.clinic_id = c.id),
        'failed_emails_30_days', (select count(*) from public.notifications x where x.clinic_id = c.id and x.failed_at > now() - interval '30 days')))
    from public.clinics c where c.id = p_clinic_id);
end $$;

-- The first screen. Money counts on the day it was recorded, in Pakistan.
create function public.platform_overview()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_month timestamptz := date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi';
begin
  perform private.require_platform_reader();
  return (
    with state as (
      select c.id, c.name, c.created_at, s.expires_at, case when c.status = 'suspended' then 'suspended' when s.expires_at is null or s.expires_at <= now() or s.status = 'suspended' then 'lapsed'
        when s.status = 'trialing' then 'trial' else 'paying' end as state
      from public.clinics c left join public.subscriptions s on s.clinic_id = c.id and s.status <> 'cancelled'
    )
    select jsonb_build_object(
      'trial', count(*) filter (where t.state = 'trial'), 'paying', count(*) filter (where t.state = 'paying'),
      'lapsed', count(*) filter (where t.state = 'lapsed'), 'suspended', count(*) filter (where t.state = 'suspended'),
      'new_this_month', count(*) filter (where t.created_at >= v_month),
      'received_this_month_minor', (select coalesce(sum(y.amount_minor), 0) from public.subscription_payments y where y.voided_at is null and y.created_at >= v_month),
      'open_support', (select count(*) from public.support_requests r where r.status = 'open'),
      'ending_soon', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'state', e.state, 'expires_at', e.expires_at) order by e.expires_at), '[]'::jsonb)
        from (select x.* from state x where x.state in ('trial', 'paying') and x.expires_at < now() + interval '14 days' order by x.expires_at limit 20) e))
    from state t);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('require_support_contact', 'support_thread', 'grant_state', 'end_grant'))
      or (n.nspname = 'public' and p.proname in ('create_support_request', 'list_support_requests', 'open_support_request', 'reply_support_request', 'close_support_request',
        'list_support_access', 'decide_support_access', 'end_support_access', 'platform_list_support', 'platform_open_support', 'platform_reply_support',
        'platform_request_access', 'platform_my_access', 'platform_end_access', 'platform_view_clinic', 'platform_overview'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
