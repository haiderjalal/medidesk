-- Phase 3: appointments, their history, and the waiting queue.
--
-- Every write goes through a function. Overlaps are refused by an exclusion
-- constraint, so when two people book the same time exactly one succeeds.

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  doctor_id uuid not null,
  service_id uuid not null,
  location_id uuid,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null check (status in ('pending', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show')),
  note text check (char_length(note) <= 300),
  cancelled_reason text check (char_length(cancelled_reason) <= 300),
  recurrence_group_id uuid,
  -- Repeating a request returns the first result instead of booking twice.
  idempotency_key uuid not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, idempotency_key),
  constraint appointments_time_valid check (ends_at > starts_at),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict,
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict,
  foreign key (clinic_id, service_id) references public.services (clinic_id, id) on delete restrict,
  foreign key (clinic_id, location_id) references public.clinic_locations (clinic_id, id) on delete restrict,
  -- '[)' allows one appointment to start as another ends.
  constraint appointments_no_doctor_overlap exclude using gist (
    clinic_id with =, doctor_id with =, tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending', 'confirmed', 'checked_in', 'in_progress'))
);
create index appointments_time_idx on public.appointments (clinic_id, starts_at);
create index appointments_doctor_idx on public.appointments (clinic_id, doctor_id, starts_at);
create index appointments_patient_idx on public.appointments (clinic_id, patient_id, starts_at desc);
create index appointments_service_idx on public.appointments (clinic_id, service_id);
create index appointments_location_idx on public.appointments (clinic_id, location_id);

create table public.appointment_status_history (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  appointment_id uuid not null,
  old_status text,
  new_status text not null,
  old_starts_at timestamptz,
  new_starts_at timestamptz not null,
  reason text check (char_length(reason) <= 300),
  actor_id uuid not null,
  -- The actual time, because one transaction can book a whole series.
  created_at timestamptz not null default clock_timestamp(),
  foreign key (clinic_id, appointment_id) references public.appointments (clinic_id, id) on delete restrict
);
create index appointment_status_history_idx on public.appointment_status_history (clinic_id, appointment_id, created_at);

create table public.waiting_queue (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  doctor_id uuid not null,
  -- Null for a walk-in.
  appointment_id uuid,
  service_date date not null,
  token_number integer not null check (token_number > 0),
  is_urgent boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'called', 'in_progress', 'completed', 'left')),
  called_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, doctor_id, service_date, token_number),
  unique (clinic_id, appointment_id),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict,
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict,
  foreign key (clinic_id, appointment_id) references public.appointments (clinic_id, id) on delete restrict
);
create index waiting_queue_patient_idx on public.waiting_queue (clinic_id, patient_id);
create index waiting_queue_day_idx on public.waiting_queue (clinic_id, service_date);
create unique index waiting_queue_once_idx on public.waiting_queue (clinic_id, doctor_id, service_date, patient_id)
  where status in ('waiting', 'called', 'in_progress');

do $$
declare t text;
begin
  foreach t in array array['appointments', 'appointment_status_history', 'waiting_queue'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (clinic_id in (select private.clinics_with_permission(''appointments.read'')))', t || '_select', t);
  end loop;
  foreach t in array array['appointments', 'waiting_queue'] loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function private.set_updated_at()', t);
    execute format('create trigger prevent_clinic_change before update on public.%I
      for each row execute function private.prevent_clinic_change()', t);
  end loop;
end $$;
create trigger append_only before update or delete on public.appointment_status_history
  for each row execute function private.reject_change();
create trigger append_only_truncate before truncate on public.appointment_status_history
  for each statement execute function private.reject_change();

-- ---------------------------------------------------------------------------
-- Working time
-- ---------------------------------------------------------------------------
create function private.clinic_timezone(p_clinic_id uuid)
returns text language sql stable security definer set search_path = ''
as $$ select c.timezone from public.clinics c where c.id = p_clinic_id; $$;

-- When a doctor works between two moments. Neighbouring periods are merged, so
-- hours either side of midnight count as one stretch. Extra hours reopen a
-- clinic holiday, but nothing overrides the doctor's own leave.
create function private.open_hours(p_clinic_id uuid, p_doctor_id uuid, p_from timestamptz, p_to timestamptz)
returns tstzmultirange language plpgsql stable security definer set search_path = ''
as $$
declare
  v_zone text := private.clinic_timezone(p_clinic_id);
  v_weekly tstzmultirange; v_holidays tstzmultirange; v_extra tstzmultirange; v_leave tstzmultirange;
begin
  select coalesce(range_agg(tstzrange(x.lo, x.hi, '[)')), '{}'::tstzmultirange) into v_weekly
  from (
    select (g.day::date + a.start_time) at time zone v_zone as lo, (g.day::date + a.end_time) at time zone v_zone as hi
    from generate_series((p_from at time zone v_zone)::date - 1, (p_to at time zone v_zone)::date + 1, interval '1 day') as g (day)
    join public.doctor_availability a
      on a.clinic_id = p_clinic_id and a.doctor_id = p_doctor_id and a.weekday = extract(dow from g.day)
  ) x where x.lo < x.hi;

  select
    coalesce(range_agg(tstzrange(e.starts_at, e.ends_at, '[)')) filter (where e.kind = 'holiday'), '{}'::tstzmultirange),
    coalesce(range_agg(tstzrange(e.starts_at, e.ends_at, '[)')) filter (where e.kind = 'extra_hours'), '{}'::tstzmultirange),
    coalesce(range_agg(tstzrange(e.starts_at, e.ends_at, '[)')) filter (where e.kind = 'leave'), '{}'::tstzmultirange)
  into v_holidays, v_extra, v_leave
  from public.availability_exceptions e
  where e.clinic_id = p_clinic_id and e.active and (e.doctor_id = p_doctor_id or e.doctor_id is null)
    and e.starts_at < p_to + interval '1 day' and e.ends_at > p_from - interval '1 day';

  return v_weekly - v_holidays + v_extra - v_leave;
end $$;

-- The length of a service, once it is certain this doctor can provide it.
create function private.require_bookable_service(p_clinic_id uuid, p_doctor_id uuid, p_service_id uuid)
returns interval language plpgsql stable security definer set search_path = ''
as $$
declare v_minutes integer;
begin
  if not exists (
    select 1 from public.doctor_profiles d
    join public.clinic_members m on m.clinic_id = d.clinic_id and m.user_id = d.user_id
    where d.clinic_id = p_clinic_id and d.user_id = p_doctor_id and d.active and m.status = 'active'
  ) then raise exception 'DOCTOR_UNAVAILABLE' using errcode = 'P0001'; end if;
  select s.duration_minutes into v_minutes from public.services s
  join public.doctor_services ds on ds.clinic_id = s.clinic_id and ds.service_id = s.id
  where s.clinic_id = p_clinic_id and s.id = p_service_id and s.active and ds.doctor_id = p_doctor_id and ds.active;
  if not found then raise exception 'SERVICE_UNAVAILABLE' using errcode = 'P0001'; end if;
  return make_interval(mins => v_minutes);
end $$;

create function private.require_open(p_clinic_id uuid, p_doctor_id uuid, p_starts_at timestamptz, p_ends_at timestamptz)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_starts_at < now() then raise exception 'TIME_PASSED' using errcode = 'P0001'; end if;
  if not private.open_hours(p_clinic_id, p_doctor_id, p_starts_at, p_ends_at) @> tstzrange(p_starts_at, p_ends_at, '[)') then
    raise exception 'OUTSIDE_HOURS' using errcode = 'P0001';
  end if;
end $$;

create function private.location_at(p_clinic_id uuid, p_doctor_id uuid, p_starts_at timestamptz)
returns uuid language sql stable security definer set search_path = ''
as $$
  select a.location_id from public.doctor_availability a,
    lateral (select p_starts_at at time zone private.clinic_timezone(p_clinic_id) as moment) l
  where a.clinic_id = p_clinic_id and a.doctor_id = p_doctor_id
    and a.weekday = extract(dow from l.moment) and l.moment::time >= a.start_time and l.moment::time < a.end_time;
$$;

-- Free starting times. They follow on from existing bookings, so mixed lengths leave no odd gaps.
create function public.get_open_slots(
  p_clinic_id uuid, p_doctor_id uuid, p_service_id uuid, p_from date, p_days integer, p_ignore_appointment_id uuid default null
) returns table (slot_start timestamptz, slot_end timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_zone text := private.clinic_timezone(p_clinic_id);
  v_length interval; v_from timestamptz; v_to timestamptz; v_busy tstzmultirange;
begin
  perform private.require_permission(p_clinic_id, 'appointments.read');
  v_length := private.require_bookable_service(p_clinic_id, p_doctor_id, p_service_id);
  v_from := p_from::timestamp at time zone v_zone;
  v_to := (p_from + least(greatest(p_days, 1), 14))::timestamp at time zone v_zone;
  select coalesce(range_agg(tstzrange(a.starts_at, a.ends_at, '[)')), '{}'::tstzmultirange) into v_busy
  from public.appointments a
  where a.clinic_id = p_clinic_id and a.doctor_id = p_doctor_id
    and a.status in ('pending', 'confirmed', 'checked_in', 'in_progress')
    and a.id is distinct from p_ignore_appointment_id
    and a.starts_at < v_to + interval '1 day' and a.ends_at > v_from - interval '1 day';
  return query
  select s.start_at, s.start_at + v_length
  from unnest(private.open_hours(p_clinic_id, p_doctor_id, v_from, v_to) - v_busy) as r (free)
  cross join lateral generate_series(lower(r.free), upper(r.free) - v_length, v_length) as s (start_at)
  where s.start_at >= greatest(v_from, now()) and s.start_at < v_to
  order by 1;
end $$;

-- p_starts and p_ends are clinic-local times. Returns how many booked appointments fall inside the
-- closure. They are left alone, because only the clinic can decide what to do with them.
create function public.add_availability_exception(
  p_clinic_id uuid, p_doctor_id uuid, p_kind text, p_starts timestamp, p_ends timestamp, p_note text
) returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_zone text := private.clinic_timezone(p_clinic_id);
  v_from timestamptz := p_starts at time zone v_zone;
  v_to timestamptz := p_ends at time zone v_zone;
begin
  if p_kind = 'holiday' then perform private.require_permission(p_clinic_id, 'availability.manage');
  else perform private.require_schedule_access(p_clinic_id, p_doctor_id); end if;
  insert into public.availability_exceptions (clinic_id, doctor_id, kind, starts_at, ends_at, note)
  values (p_clinic_id, p_doctor_id, p_kind, v_from, v_to, nullif(btrim(p_note), ''));
  if p_kind = 'extra_hours' then return 0; end if;
  return (
    select count(*) from public.appointments a
    where a.clinic_id = p_clinic_id and (p_doctor_id is null or a.doctor_id = p_doctor_id)
      and a.status in ('pending', 'confirmed') and a.starts_at < v_to and a.ends_at > v_from
  );
end $$;

create function public.remove_availability_exception(p_clinic_id uuid, p_exception_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.availability_exceptions;
begin
  select * into v_row from public.availability_exceptions where clinic_id = p_clinic_id and id = p_exception_id;
  if v_row.doctor_id is null then perform private.require_permission(p_clinic_id, 'availability.manage');
  else perform private.require_schedule_access(p_clinic_id, v_row.doctor_id); end if;
  update public.availability_exceptions set active = false where clinic_id = p_clinic_id and id = p_exception_id;
end $$;

-- ---------------------------------------------------------------------------
-- Booking
-- ---------------------------------------------------------------------------
create function private.create_appointment(
  p_clinic_id uuid, p_patient_id uuid, p_doctor_id uuid, p_service_id uuid, p_starts_at timestamptz,
  p_status text, p_note text, p_key uuid, p_group uuid
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_ends timestamptz; v_patient_status text;
begin
  select id into v_id from public.appointments where clinic_id = p_clinic_id and idempotency_key = p_key;
  if found then return v_id; end if;
  select status into v_patient_status from public.patients where clinic_id = p_clinic_id and id = p_patient_id for share;
  if not found then raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_patient_status <> 'active' then raise exception 'PATIENT_NOT_ACTIVE' using errcode = 'P0001'; end if;
  v_ends := p_starts_at + private.require_bookable_service(p_clinic_id, p_doctor_id, p_service_id);
  perform private.require_open(p_clinic_id, p_doctor_id, p_starts_at, v_ends);
  begin
    insert into public.appointments (clinic_id, patient_id, doctor_id, service_id, location_id, starts_at, ends_at,
      status, note, idempotency_key, recurrence_group_id)
    values (p_clinic_id, p_patient_id, p_doctor_id, p_service_id,
      private.location_at(p_clinic_id, p_doctor_id, p_starts_at), p_starts_at, v_ends,
      p_status, nullif(btrim(p_note), ''), p_key, p_group)
    returning id into v_id;
  exception
    when exclusion_violation or unique_violation then
      -- The same request may have finished in the meantime.
      select id into v_id from public.appointments where clinic_id = p_clinic_id and idempotency_key = p_key;
      if found then return v_id; end if;
      raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
  insert into public.appointment_status_history (clinic_id, appointment_id, new_status, new_starts_at, actor_id)
  values (p_clinic_id, v_id, p_status, p_starts_at, (select private.current_user_id()));
  perform private.write_audit(p_clinic_id, 'appointment.booked', 'appointments', v_id);
  return v_id;
end $$;

create function public.book_appointment(
  p_clinic_id uuid, p_patient_id uuid, p_doctor_id uuid, p_service_id uuid, p_starts_at timestamptz, p_note text, p_key uuid
) returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'appointments.create');
  return private.create_appointment(p_clinic_id, p_patient_id, p_doctor_id, p_service_id, p_starts_at, 'confirmed', p_note, p_key, null);
end $$;

-- Books each date on its own and reports the ones that could not be booked.
-- The local time stays the same when clocks change.
create function public.book_appointment_series(
  p_clinic_id uuid, p_patient_id uuid, p_doctor_id uuid, p_service_id uuid, p_starts_at timestamptz, p_note text, p_key uuid,
  p_every_weeks integer, p_occurrences integer
) returns table (occurrence_start timestamptz, appointment_id uuid, problem text)
language plpgsql security definer set search_path = ''
as $$
declare v_zone text := private.clinic_timezone(p_clinic_id); v_local timestamp; n integer;
begin
  perform private.require_permission(p_clinic_id, 'appointments.create');
  if p_every_weeks not between 1 and 12 or p_occurrences not between 2 and 26 then
    raise exception 'invalid series' using errcode = '22023';
  end if;
  v_local := p_starts_at at time zone v_zone;
  for n in 0 .. p_occurrences - 1 loop
    occurrence_start := (v_local + make_interval(weeks => n * p_every_weeks)) at time zone v_zone;
    begin
      appointment_id := private.create_appointment(p_clinic_id, p_patient_id, p_doctor_id, p_service_id, occurrence_start,
        'confirmed', p_note, md5(p_key::text || ':' || n)::uuid, p_key);
      problem := null;
    exception when raise_exception then
      appointment_id := null;
      problem := sqlerrm;
    end;
    return next;
  end loop;
end $$;

create function private.lock_appointment(p_clinic_id uuid, p_id uuid)
returns public.appointments language plpgsql security definer set search_path = ''
as $$
declare v_row public.appointments;
begin
  select * into v_row from public.appointments where clinic_id = p_clinic_id and id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND' using errcode = 'P0001'; end if;
  return v_row;
end $$;

-- Keeps the doctor, service and length, and only moves the time.
create function public.reschedule_appointment(p_clinic_id uuid, p_appointment_id uuid, p_starts_at timestamptz, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.appointments; v_ends timestamptz;
begin
  perform private.require_permission(p_clinic_id, 'appointments.update');
  v_row := private.lock_appointment(p_clinic_id, p_appointment_id);
  if v_row.status not in ('pending', 'confirmed') then
    raise exception 'STATUS_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  if v_row.starts_at = p_starts_at then return; end if;
  perform private.require_bookable_service(p_clinic_id, v_row.doctor_id, v_row.service_id);
  v_ends := p_starts_at + (v_row.ends_at - v_row.starts_at);
  perform private.require_open(p_clinic_id, v_row.doctor_id, p_starts_at, v_ends);
  begin
    update public.appointments set starts_at = p_starts_at, ends_at = v_ends,
      location_id = private.location_at(p_clinic_id, v_row.doctor_id, p_starts_at)
    where id = v_row.id;
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
  insert into public.appointment_status_history
    (clinic_id, appointment_id, old_status, new_status, old_starts_at, new_starts_at, reason, actor_id)
  values (p_clinic_id, v_row.id, v_row.status, v_row.status, v_row.starts_at, p_starts_at,
    nullif(btrim(p_reason), ''), (select private.current_user_id()));
  perform private.write_audit(p_clinic_id, 'appointment.rescheduled', 'appointments', v_row.id);
end $$;

-- ---------------------------------------------------------------------------
-- Status changes and the queue
-- ---------------------------------------------------------------------------
create function private.enqueue(p_clinic_id uuid, p_patient_id uuid, p_doctor_id uuid, p_appointment_id uuid, p_is_urgent boolean)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_today date := (now() at time zone private.clinic_timezone(p_clinic_id))::date; v_token integer;
begin
  -- Tokens for one doctor are handed out one at a time.
  perform 1 from public.doctor_profiles where clinic_id = p_clinic_id and user_id = p_doctor_id for update;
  if exists (
    select 1 from public.waiting_queue q
    where q.clinic_id = p_clinic_id and q.doctor_id = p_doctor_id and q.service_date = v_today
      and q.patient_id = p_patient_id and q.status in ('waiting', 'called', 'in_progress')
  ) then raise exception 'ALREADY_IN_QUEUE' using errcode = 'P0001'; end if;
  select coalesce(max(q.token_number), 0) + 1 into v_token from public.waiting_queue q
  where q.clinic_id = p_clinic_id and q.doctor_id = p_doctor_id and q.service_date = v_today;
  insert into public.waiting_queue (clinic_id, patient_id, doctor_id, appointment_id, service_date, token_number, is_urgent)
  values (p_clinic_id, p_patient_id, p_doctor_id, p_appointment_id, v_today, v_token, p_is_urgent);
  return v_token;
end $$;

create function private.apply_appointment_status(p_row public.appointments, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_zone text := private.clinic_timezone(p_row.clinic_id);
begin
  if not (case p_row.status
    when 'pending' then p_status in ('confirmed', 'cancelled')
    when 'confirmed' then p_status in ('checked_in', 'cancelled', 'no_show')
    when 'checked_in' then p_status in ('in_progress', 'cancelled')
    when 'in_progress' then p_status = 'completed'
    else false end) then
    raise exception 'STATUS_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  if p_status = 'no_show' and p_row.starts_at > now() then raise exception 'TOO_EARLY' using errcode = 'P0001'; end if;
  if p_status = 'checked_in' then
    if (p_row.starts_at at time zone v_zone)::date <> (now() at time zone v_zone)::date then
      raise exception 'NOT_TODAY' using errcode = 'P0001';
    end if;
    perform private.enqueue(p_row.clinic_id, p_row.patient_id, p_row.doctor_id, p_row.id, false);
  end if;

  update public.appointments set status = p_status,
    cancelled_reason = case when p_status = 'cancelled' then nullif(btrim(p_reason), '') end
  where id = p_row.id;
  update public.waiting_queue set
    status = case p_status when 'cancelled' then 'left' else p_status end,
    called_at = case when p_status = 'in_progress' then coalesce(called_at, now()) else called_at end,
    started_at = case when p_status = 'in_progress' then now() else started_at end,
    finished_at = case when p_status in ('completed', 'cancelled') then now() end
  where clinic_id = p_row.clinic_id and appointment_id = p_row.id and p_status in ('in_progress', 'completed', 'cancelled');

  insert into public.appointment_status_history
    (clinic_id, appointment_id, old_status, new_status, old_starts_at, new_starts_at, reason, actor_id)
  values (p_row.clinic_id, p_row.id, p_row.status, p_status, p_row.starts_at, p_row.starts_at,
    nullif(btrim(p_reason), ''), (select private.current_user_id()));
  perform private.write_audit(p_row.clinic_id, 'appointment.status_changed', 'appointments', p_row.id,
    jsonb_build_object('status', p_status));
end $$;

create function public.change_appointment_status(p_clinic_id uuid, p_appointment_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'appointments.update');
  perform private.apply_appointment_status(private.lock_appointment(p_clinic_id, p_appointment_id), p_status, p_reason);
end $$;

-- A walk-in gets a token and needs no appointment.
create function public.add_walk_in(p_clinic_id uuid, p_patient_id uuid, p_doctor_id uuid, p_is_urgent boolean)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_status text; v_token integer;
begin
  perform private.require_permission(p_clinic_id, 'queue.manage');
  select status into v_status from public.patients where clinic_id = p_clinic_id and id = p_patient_id for share;
  if not found then raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_status <> 'active' then raise exception 'PATIENT_NOT_ACTIVE' using errcode = 'P0001'; end if;
  if not exists (
    select 1 from public.doctor_profiles d
    join public.clinic_members m on m.clinic_id = d.clinic_id and m.user_id = d.user_id
    where d.clinic_id = p_clinic_id and d.user_id = p_doctor_id and d.active and m.status = 'active'
  ) then raise exception 'DOCTOR_UNAVAILABLE' using errcode = 'P0001'; end if;
  v_token := private.enqueue(p_clinic_id, p_patient_id, p_doctor_id, null, p_is_urgent);
  perform private.write_audit(p_clinic_id, 'queue.walk_in_added', 'patients', p_patient_id);
  return v_token;
end $$;

create function public.update_queue_entry(p_clinic_id uuid, p_entry_id uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_entry public.waiting_queue; v_appointment public.appointments;
begin
  perform private.require_permission(p_clinic_id, 'queue.manage');
  select * into v_entry from public.waiting_queue where clinic_id = p_clinic_id and id = p_entry_id;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND' using errcode = 'P0001'; end if;
  -- Always the appointment first and then the queue, so two people cannot block each other.
  if v_entry.appointment_id is not null then
    v_appointment := private.lock_appointment(p_clinic_id, v_entry.appointment_id);
  end if;
  select * into v_entry from public.waiting_queue where id = p_entry_id for update;
  if not (case v_entry.status
    when 'waiting' then p_status in ('called', 'in_progress', 'left')
    when 'called' then p_status in ('waiting', 'in_progress', 'left')
    when 'in_progress' then p_status = 'completed'
    else false end) then
    raise exception 'STATUS_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  if v_entry.appointment_id is not null and p_status in ('in_progress', 'completed', 'left') then
    perform private.apply_appointment_status(v_appointment,
      case p_status when 'left' then 'cancelled' else p_status end,
      case p_status when 'left' then 'Left before being seen' end);
    return;
  end if;
  update public.waiting_queue set status = p_status,
    called_at = case p_status when 'waiting' then null when 'called' then now() else coalesce(called_at, now()) end,
    started_at = case when p_status = 'in_progress' then now() else started_at end,
    finished_at = case when p_status in ('completed', 'left') then now() end
  where id = v_entry.id;
end $$;

-- ---------------------------------------------------------------------------
revoke execute on function
  private.clinic_timezone(uuid), private.open_hours(uuid, uuid, timestamptz, timestamptz),
  private.require_bookable_service(uuid, uuid, uuid), private.require_open(uuid, uuid, timestamptz, timestamptz),
  private.location_at(uuid, uuid, timestamptz),
  private.create_appointment(uuid, uuid, uuid, uuid, timestamptz, text, text, uuid, uuid),
  private.lock_appointment(uuid, uuid), private.enqueue(uuid, uuid, uuid, uuid, boolean),
  private.apply_appointment_status(public.appointments, text, text),
  public.get_open_slots(uuid, uuid, uuid, date, integer, uuid),
  public.add_availability_exception(uuid, uuid, text, timestamp, timestamp, text),
  public.remove_availability_exception(uuid, uuid),
  public.book_appointment(uuid, uuid, uuid, uuid, timestamptz, text, uuid),
  public.book_appointment_series(uuid, uuid, uuid, uuid, timestamptz, text, uuid, integer, integer),
  public.reschedule_appointment(uuid, uuid, timestamptz, text),
  public.change_appointment_status(uuid, uuid, text, text),
  public.add_walk_in(uuid, uuid, uuid, boolean),
  public.update_queue_entry(uuid, uuid, text)
from public, anon, authenticated;
grant execute on function
  public.get_open_slots(uuid, uuid, uuid, date, integer, uuid),
  public.add_availability_exception(uuid, uuid, text, timestamp, timestamp, text),
  public.remove_availability_exception(uuid, uuid),
  public.book_appointment(uuid, uuid, uuid, uuid, timestamptz, text, uuid),
  public.book_appointment_series(uuid, uuid, uuid, uuid, timestamptz, text, uuid, integer, integer),
  public.reschedule_appointment(uuid, uuid, timestamptz, text),
  public.change_appointment_status(uuid, uuid, text, text),
  public.add_walk_in(uuid, uuid, uuid, boolean),
  public.update_queue_entry(uuid, uuid, text)
to authenticated;
