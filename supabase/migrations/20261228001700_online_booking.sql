-- Phase 6, part 2: public clinic pages and online booking.
--
-- Visitors are anonymous and "anon" still has no access to anything. The public
-- functions are granted to the server only, which limits how often they can be
-- called. A request holds its time until staff confirm or decline it.

alter table public.clinics add column online_booking boolean not null default false;

create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  doctor_id uuid not null,
  service_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  status text not null default 'waiting' check (status in ('waiting', 'confirmed', 'declined')),
  appointment_id uuid,
  decline_reason text check (char_length(decline_reason) <= 300),
  decided_by uuid,
  decided_at timestamptz,
  -- Sending the same request twice keeps one.
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  check ((status = 'waiting') = (decided_at is null)),
  check (appointment_id is null or status = 'confirmed'),
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict,
  foreign key (clinic_id, service_id) references public.services (clinic_id, id) on delete restrict,
  foreign key (clinic_id, appointment_id) references public.appointments (clinic_id, id) on delete restrict,
  constraint booking_requests_no_overlap exclude using gist (
    clinic_id with =, doctor_id with =, tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status = 'waiting')
);
create index booking_requests_doctor_idx on public.booking_requests (clinic_id, doctor_id);
create index booking_requests_service_idx on public.booking_requests (clinic_id, service_id);
create index booking_requests_appointment_idx on public.booking_requests (clinic_id, appointment_id);
create index booking_requests_waiting_idx on public.booking_requests (clinic_id, starts_at) where status = 'waiting';
create index booking_requests_created_idx on public.booking_requests (clinic_id, created_at);

alter table public.booking_requests enable row level security;
revoke all on public.booking_requests from public, anon, authenticated;
grant select on public.booking_requests to authenticated;
create policy booking_requests_select on public.booking_requests for select to authenticated
  using (clinic_id in (select private.clinics_with_permission('appointments.read')));
create trigger prevent_clinic_change before update on public.booking_requests
  for each row execute function private.prevent_clinic_change();

-- ---------------------------------------------------------------------------
-- One doctor, one booking at a time, across both tables
-- ---------------------------------------------------------------------------
-- An exclusion constraint covers one table only. Whoever holds this lock sees every booking made before.
create function private.lock_schedule(p_clinic_id uuid, p_doctor_id uuid)
returns void language sql security definer set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended(p_clinic_id::text || p_doctor_id::text, 0)); $$;

create function private.respect_booking_requests()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status not in ('pending', 'confirmed', 'checked_in', 'in_progress') then return new; end if;
  perform private.lock_schedule(new.clinic_id, new.doctor_id);
  if exists (
    select 1 from public.booking_requests r
    where r.clinic_id = new.clinic_id and r.doctor_id = new.doctor_id and r.status = 'waiting'
      and tstzrange(r.starts_at, r.ends_at, '[)') && tstzrange(new.starts_at, new.ends_at, '[)')
  ) then
    -- The same error as an overlap with an appointment, which every caller already handles.
    raise exception 'an online request holds this time' using errcode = 'exclusion_violation';
  end if;
  return new;
end $$;
create trigger respect_booking_requests before insert or update of starts_at, ends_at, doctor_id on public.appointments
  for each row execute function private.respect_booking_requests();

create function private.free_slots(p_clinic_id uuid, p_doctor_id uuid, p_service_id uuid, p_from date, p_days integer, p_ignore_appointment_id uuid)
returns table (slot_start timestamptz, slot_end timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_zone text := private.clinic_timezone(p_clinic_id);
  v_length interval; v_from timestamptz; v_to timestamptz; v_busy tstzmultirange;
begin
  v_length := private.require_bookable_service(p_clinic_id, p_doctor_id, p_service_id);
  v_from := p_from::timestamp at time zone v_zone;
  v_to := (p_from + least(greatest(p_days, 1), 14))::timestamp at time zone v_zone;
  select coalesce(range_agg(tstzrange(b.starts_at, b.ends_at, '[)')), '{}'::tstzmultirange) into v_busy
  from (
    select a.starts_at, a.ends_at from public.appointments a
    where a.clinic_id = p_clinic_id and a.doctor_id = p_doctor_id
      and a.status in ('pending', 'confirmed', 'checked_in', 'in_progress')
      and a.id is distinct from p_ignore_appointment_id
      and a.starts_at < v_to + interval '1 day' and a.ends_at > v_from - interval '1 day'
    union all
    select r.starts_at, r.ends_at from public.booking_requests r
    where r.clinic_id = p_clinic_id and r.doctor_id = p_doctor_id and r.status = 'waiting'
      and r.starts_at < v_to + interval '1 day' and r.ends_at > v_from - interval '1 day'
  ) b;
  return query
  select s.start_at, s.start_at + v_length
  from unnest(private.open_hours(p_clinic_id, p_doctor_id, v_from, v_to) - v_busy) as r (free)
  cross join lateral generate_series(lower(r.free), upper(r.free) - v_length, v_length) as s (start_at)
  where s.start_at >= greatest(v_from, now()) and s.start_at < v_to
  order by 1;
end $$;

create or replace function public.get_open_slots(
  p_clinic_id uuid, p_doctor_id uuid, p_service_id uuid, p_from date, p_days integer, p_ignore_appointment_id uuid default null
) returns table (slot_start timestamptz, slot_end timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'appointments.read');
  return query select * from private.free_slots(p_clinic_id, p_doctor_id, p_service_id, p_from, p_days, p_ignore_appointment_id);
end $$;

-- ---------------------------------------------------------------------------
-- What a clinic offers online
-- ---------------------------------------------------------------------------
create function public.save_public_page(p_clinic_id uuid, p_is_public boolean, p_online_booking boolean, p_doctor_ids uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'clinic.settings.manage');
  if not private.clinic_is_writable(p_clinic_id) then raise exception 'CLINIC_READ_ONLY' using errcode = 'P0001'; end if;
  update public.clinics set is_public = p_is_public, online_booking = p_online_booking where id = p_clinic_id;
  update public.doctor_profiles set is_public = (user_id = any (p_doctor_ids))
  where clinic_id = p_clinic_id and is_public is distinct from (user_id = any (p_doctor_ids));
  perform private.write_audit(p_clinic_id, 'clinic.public_page_changed', 'clinics', p_clinic_id,
    jsonb_build_object('is_public', p_is_public, 'online_booking', p_online_booking));
end $$;

create function private.accepts_online_booking(p_clinic_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select private.clinic_is_writable(p_clinic_id) and exists (select 1 from public.clinics c where c.id = p_clinic_id and c.online_booking); $$;

-- Doctors the clinic shows, with the services each one offers.
create function private.public_doctors(p_clinic_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.user_id, 'name', private.person_name(d.user_id),
      'qualifications', coalesce(d.qualifications, ''), 'specialty', coalesce(sp.name, ''), 'services', x.services)
    order by private.person_name(d.user_id), d.user_id), '[]'::jsonb)
  from public.doctor_profiles d
  join public.clinic_members m on m.clinic_id = d.clinic_id and m.user_id = d.user_id and m.status = 'active'
  left join public.medical_specialties sp on sp.id = d.specialty_id
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'minutes', s.duration_minutes) order by s.name, s.id), '[]'::jsonb) as services
    from public.doctor_services ds join public.services s on s.clinic_id = ds.clinic_id and s.id = ds.service_id
    where ds.clinic_id = d.clinic_id and ds.doctor_id = d.user_id and ds.active and s.active
  ) x
  where d.clinic_id = p_clinic_id and d.active and d.is_public;
$$;

-- Two hours' notice, so staff can see a request before its time; and at most 30 days ahead.
create function private.require_online_slot(p_clinic_id uuid, p_doctor_id uuid, p_starts_at timestamptz)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.accepts_online_booking(p_clinic_id) then raise exception 'ONLINE_BOOKING_CLOSED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.doctor_profiles d where d.clinic_id = p_clinic_id and d.user_id = p_doctor_id and d.is_public) then
    raise exception 'DOCTOR_UNAVAILABLE' using errcode = 'P0001';
  end if;
  if p_starts_at is not null and (p_starts_at < now() + interval '2 hours' or p_starts_at > now() + interval '30 days') then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end if;
end $$;

create function private.online_slots(p_clinic_id uuid, p_doctor_id uuid, p_service_id uuid, p_from date)
returns setof timestamptz language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_online_slot(p_clinic_id, p_doctor_id, null);
  return query select s.slot_start from private.free_slots(p_clinic_id, p_doctor_id, p_service_id, p_from, 7, null) s
  where s.slot_start between now() + interval '2 hours' and now() + interval '30 days';
end $$;

-- ---------------------------------------------------------------------------
-- Visitors, through the server only
-- ---------------------------------------------------------------------------
create function private.public_clinic_id(p_slug text)
returns uuid language sql stable security definer set search_path = ''
as $$ select c.id from public.clinics c where c.slug = p_slug and c.is_public and c.status = 'active'; $$;

create function public.get_public_clinic(p_slug text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('name', c.name, 'slug', c.slug, 'phone', c.phone, 'email', c.email,
    'address', concat_ws(', ', nullif(c.address, ''), nullif(c.city, '')), 'timezone', c.timezone,
    'accepts_booking', private.accepts_online_booking(c.id), 'doctors', private.public_doctors(c.id))
  from public.clinics c where c.id = private.public_clinic_id(p_slug);
$$;

create function public.get_public_slots(p_slug text, p_doctor_id uuid, p_service_id uuid, p_from date)
returns setof timestamptz language sql stable security definer set search_path = ''
as $$ select private.online_slots(private.public_clinic_id(p_slug), p_doctor_id, p_service_id, p_from); $$;

create function public.request_booking(
  p_slug text, p_doctor_id uuid, p_service_id uuid, p_starts_at timestamptz, p_full_name text, p_phone_e164 text, p_key uuid
) returns void language plpgsql security definer set search_path = ''
as $$
declare v_clinic uuid := private.public_clinic_id(p_slug); v_ends timestamptz;
begin
  if exists (select 1 from public.booking_requests where idempotency_key = p_key) then return; end if;
  perform private.require_online_slot(v_clinic, p_doctor_id, p_starts_at);
  v_ends := p_starts_at + private.require_bookable_service(v_clinic, p_doctor_id, p_service_id);
  perform private.require_open(v_clinic, p_doctor_id, p_starts_at, v_ends);
  -- Every request holds a time, so nobody may hold many. The clinic limit stops a flood from many addresses.
  if (select count(*) from public.booking_requests r where r.clinic_id = v_clinic and r.status = 'waiting' and r.starts_at > now()
        and r.phone_e164 = p_phone_e164) >= 2
    or (select count(*) from public.booking_requests r where r.clinic_id = v_clinic and r.created_at > now() - interval '1 day') >= 100
  then raise exception 'TOO_MANY_REQUESTS' using errcode = 'P0001'; end if;

  perform private.lock_schedule(v_clinic, p_doctor_id);
  if exists (
    select 1 from public.appointments a
    where a.clinic_id = v_clinic and a.doctor_id = p_doctor_id and a.status in ('pending', 'confirmed', 'checked_in', 'in_progress')
      and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(p_starts_at, v_ends, '[)')
  ) then raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001'; end if;
  begin
    insert into public.booking_requests (clinic_id, doctor_id, service_id, starts_at, ends_at, full_name, phone_e164, idempotency_key)
    values (v_clinic, p_doctor_id, p_service_id, p_starts_at, v_ends, btrim(p_full_name), p_phone_e164, p_key);
  exception when exclusion_violation or unique_violation then
    if exists (select 1 from public.booking_requests where idempotency_key = p_key) then return; end if;
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Staff: deciding
-- ---------------------------------------------------------------------------
create function private.lock_booking_request(p_clinic_id uuid, p_request_id uuid)
returns public.booking_requests language plpgsql security definer set search_path = ''
as $$
declare v_row public.booking_requests;
begin
  select * into v_row from public.booking_requests where clinic_id = p_clinic_id and id = p_request_id for update;
  if not found or v_row.status <> 'waiting' then raise exception 'BOOKING_REQUEST_DONE' using errcode = 'P0001'; end if;
  return v_row;
end $$;

create function public.confirm_booking_request(p_clinic_id uuid, p_request_id uuid, p_patient_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_row public.booking_requests; v_appointment uuid;
begin
  perform private.require_permission(p_clinic_id, 'appointments.create');
  v_row := private.lock_booking_request(p_clinic_id, p_request_id);
  -- First, so the request no longer holds the time the appointment needs.
  update public.booking_requests set status = 'confirmed', decided_at = now(), decided_by = (select private.current_user_id()) where id = v_row.id;
  v_appointment := private.create_appointment(p_clinic_id, p_patient_id, v_row.doctor_id, v_row.service_id, v_row.starts_at, 'confirmed', null, v_row.id, null);
  update public.booking_requests set appointment_id = v_appointment where id = v_row.id;
  return v_appointment;
end $$;

create function public.decline_booking_request(p_clinic_id uuid, p_request_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.booking_requests;
begin
  perform private.require_permission(p_clinic_id, 'appointments.update');
  v_row := private.lock_booking_request(p_clinic_id, p_request_id);
  update public.booking_requests set status = 'declined', decided_at = now(), decided_by = (select private.current_user_id()),
    decline_reason = nullif(btrim(p_reason), '') where id = v_row.id;
  perform private.write_audit(p_clinic_id, 'booking_request.declined', 'booking_requests', v_row.id);
end $$;

-- ---------------------------------------------------------------------------
-- Patients with portal access: a real appointment, waiting for the clinic
-- ---------------------------------------------------------------------------
create function public.get_my_booking_options(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  return case when private.accepts_online_booking(v_account.clinic_id) then private.public_doctors(v_account.clinic_id) else '[]'::jsonb end;
end $$;

create function public.get_my_open_slots(p_account_id uuid, p_doctor_id uuid, p_service_id uuid, p_from date)
returns setof timestamptz language plpgsql stable security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  return query select private.online_slots(v_account.clinic_id, p_doctor_id, p_service_id, p_from);
end $$;

create function public.book_my_appointment(p_account_id uuid, p_doctor_id uuid, p_service_id uuid, p_starts_at timestamptz, p_key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id); v_id uuid;
begin
  select id into v_id from public.appointments
  where clinic_id = v_account.clinic_id and idempotency_key = p_key and patient_id = v_account.patient_id;
  if found then return v_id; end if;
  perform private.require_online_slot(v_account.clinic_id, p_doctor_id, p_starts_at);
  if (select count(*) from public.appointments a where a.clinic_id = v_account.clinic_id and a.patient_id = v_account.patient_id
        and a.status = 'pending' and a.starts_at > now()) >= 3 then
    raise exception 'TOO_MANY_REQUESTS' using errcode = 'P0001';
  end if;
  return private.create_appointment(v_account.clinic_id, v_account.patient_id, p_doctor_id, p_service_id, p_starts_at, 'pending', null, p_key, null);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('lock_schedule', 'respect_booking_requests', 'free_slots', 'accepts_online_booking', 'public_doctors',
        'require_online_slot', 'online_slots', 'public_clinic_id', 'lock_booking_request'))
      or (n.nspname = 'public' and p.proname in ('save_public_page', 'get_public_clinic', 'get_public_slots', 'request_booking',
        'confirm_booking_request', 'decline_booking_request', 'get_my_booking_options', 'get_my_open_slots', 'book_my_appointment'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text ~ '^(public\.)?(get_public_|request_booking)' then
      execute format('grant execute on function %s to service_role', f);
    elsif f::text !~ '^private\.' then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;
