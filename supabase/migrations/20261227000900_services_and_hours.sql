-- Phase 3: services, who provides them, working hours, leave and holidays.

create extension if not exists btree_gist with schema extensions;

create table public.services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  duration_minutes integer not null check (duration_minutes between 5 and 480),
  -- Paisa. Never a decimal.
  fee_minor bigint not null check (fee_minor between 0 and 100000000000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create unique index services_name_idx on public.services (clinic_id, lower(name)) where active;

create table public.doctor_services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  doctor_id uuid not null,
  service_id uuid not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, doctor_id, service_id),
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict,
  foreign key (clinic_id, service_id) references public.services (clinic_id, id) on delete restrict
);
create index doctor_services_service_idx on public.doctor_services (clinic_id, service_id);

-- Weekly hours in the clinic's own time. A break is the gap between two rows.
-- Hours past midnight are two rows: one ending at 24:00, one starting at 00:00.
create table public.doctor_availability (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  doctor_id uuid not null,
  location_id uuid,
  weekday smallint not null check (weekday between 0 and 6), -- 0 is Sunday
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict,
  foreign key (clinic_id, location_id) references public.clinic_locations (clinic_id, id) on delete restrict,
  constraint doctor_availability_no_overlap exclude using gist (
    clinic_id with =, doctor_id with =, weekday with =,
    int4range((extract(epoch from start_time) / 60)::integer, (extract(epoch from end_time) / 60)::integer) with &&
  )
);
create index doctor_availability_doctor_idx on public.doctor_availability (clinic_id, doctor_id, weekday);
create index doctor_availability_location_idx on public.doctor_availability (clinic_id, location_id);

create table public.availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  doctor_id uuid,
  kind text not null check (kind in ('leave', 'extra_hours', 'holiday')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text check (char_length(note) <= 200),
  active boolean not null default true,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '366 days'),
  -- A holiday closes the whole clinic; the rest belong to one doctor.
  check ((kind = 'holiday') = (doctor_id is null)),
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict
);
create index availability_exceptions_doctor_idx on public.availability_exceptions (clinic_id, doctor_id, starts_at);

do $$
declare t text;
begin
  foreach t in array array['services', 'doctor_services', 'doctor_availability', 'availability_exceptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    -- Every member needs these to understand a schedule. Writes go through functions.
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated
      using ((select private.is_active_member(clinic_id)))', t || '_select', t);
    execute format('create trigger prevent_clinic_change before update on public.%I
      for each row execute function private.prevent_clinic_change()', t);
  end loop;
  foreach t in array array['services', 'doctor_services', 'availability_exceptions'] loop
    execute format('create trigger set_updated_at before update on public.%I
      for each row execute function private.set_updated_at()', t);
  end loop;
  foreach t in array array['services', 'availability_exceptions'] loop
    execute format('create trigger audit_insert after insert on public.%I
      for each row execute function private.audit_insert()', t);
    execute format('create trigger audit_update after update on public.%I
      for each row execute function private.audit_update()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
create function public.save_service(
  p_clinic_id uuid, p_service_id uuid, p_name text, p_duration_minutes integer, p_fee_minor bigint,
  p_active boolean, p_doctor_ids uuid[]
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid := p_service_id;
begin
  perform private.require_permission(p_clinic_id, 'services.manage');
  begin
    if v_id is null then
      insert into public.services (clinic_id, name, duration_minutes, fee_minor, active)
      values (p_clinic_id, btrim(p_name), p_duration_minutes, p_fee_minor, p_active) returning id into v_id;
    else
      update public.services set name = btrim(p_name), duration_minutes = p_duration_minutes,
        fee_minor = p_fee_minor, active = p_active
      where clinic_id = p_clinic_id and id = v_id;
      if not found then raise exception 'SERVICE_UNAVAILABLE' using errcode = 'P0001'; end if;
    end if;
  exception when unique_violation then
    raise exception 'SERVICE_NAME_TAKEN' using errcode = 'P0001';
  end;
  update public.doctor_services set active = false
  where clinic_id = p_clinic_id and service_id = v_id and active and not (doctor_id = any (p_doctor_ids));
  insert into public.doctor_services as ds (clinic_id, doctor_id, service_id)
  select p_clinic_id, d.user_id, v_id from public.doctor_profiles d
  where d.clinic_id = p_clinic_id and d.user_id = any (p_doctor_ids)
  on conflict (clinic_id, doctor_id, service_id) do update set active = true where not ds.active;
  return v_id;
end $$;

-- Doctors may change their own schedule; managers may change anyone's.
create function private.require_schedule_access(p_clinic_id uuid, p_doctor_id uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_doctor_id = (select private.current_user_id())
     and private.holds_permission(p_clinic_id, 'availability.manage_own') then
    perform private.require_permission(p_clinic_id, 'availability.manage_own');
  else
    perform private.require_permission(p_clinic_id, 'availability.manage');
  end if;
end $$;

-- p_hours: [{"weekday": 1, "start": "09:00", "end": "13:00", "location_id": null}, ...]
create function public.set_doctor_hours(p_clinic_id uuid, p_doctor_id uuid, p_hours jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_schedule_access(p_clinic_id, p_doctor_id);
  -- Two people saving at once must not leave a mixture.
  perform 1 from public.doctor_profiles where clinic_id = p_clinic_id and user_id = p_doctor_id for update;
  if not found then raise exception 'DOCTOR_UNAVAILABLE' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_hours) > 70 then raise exception 'HOURS_OVERLAP' using errcode = 'P0001'; end if;
  delete from public.doctor_availability where clinic_id = p_clinic_id and doctor_id = p_doctor_id;
  begin
    insert into public.doctor_availability (clinic_id, doctor_id, location_id, weekday, start_time, end_time)
    select p_clinic_id, p_doctor_id, h.location_id, h.weekday, h."start", h."end"
    from jsonb_to_recordset(p_hours) as h (weekday smallint, "start" time, "end" time, location_id uuid);
  exception when exclusion_violation then
    raise exception 'HOURS_OVERLAP' using errcode = 'P0001';
  end;
  perform private.write_audit(p_clinic_id, 'availability.hours_changed', 'doctor_profiles', p_doctor_id);
end $$;

revoke execute on function
  public.save_service(uuid, uuid, text, integer, bigint, boolean, uuid[]),
  private.require_schedule_access(uuid, uuid),
  public.set_doctor_hours(uuid, uuid, jsonb)
from public, anon, authenticated;
grant execute on function
  public.save_service(uuid, uuid, text, integer, bigint, boolean, uuid[]),
  public.set_doctor_hours(uuid, uuid, jsonb)
to authenticated;
