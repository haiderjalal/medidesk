-- Phase 2: patients, contacts, identifiers, consents, medical background and access logs.

create extension if not exists pg_trgm with schema extensions;

-- Evaluated once per query rather than once per row, which matters on lists.
create function private.clinics_with_permission(p_key text)
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select m.clinic_id from public.clinic_members m
  where m.user_id = (select private.current_user_id()) and m.status = 'active'
    and private.has_permission(m.clinic_id, p_key);
$$;

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  patient_number text not null,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  gender text not null check (gender in ('male', 'female', 'other', 'unknown')),
  date_of_birth date,
  dob_is_estimated boolean not null default false,
  -- Not unique: families share a phone.
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (char_length(email) <= 254),
  address text check (char_length(address) <= 300),
  city text check (char_length(city) <= 80),
  status text not null default 'active' check (status in ('active', 'archived', 'deceased')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, patient_number),
  check (date_of_birth is not null or not dob_is_estimated),
  check (date_of_birth between date '1900-01-01' and (created_at at time zone 'utc')::date + 1)
);
create index patients_phone_idx on public.patients (clinic_id, phone_e164);
create index patients_created_idx on public.patients (clinic_id, created_at desc);
create index patients_name_idx on public.patients using gin (full_name extensions.gin_trgm_ops);

create table public.patient_contacts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  relationship text not null check (char_length(btrim(relationship)) between 2 and 60),
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  is_emergency boolean not null default false,
  is_guardian boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index patient_contacts_patient_idx on public.patient_contacts (clinic_id, patient_id);

create table public.patient_identifiers (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  type text not null check (type in ('cnic', 'b_form', 'passport', 'other')),
  -- Not readable through the API. reveal_patient_identifier returns it and logs the access.
  value text not null check (value ~ '^[A-Z0-9]{4,30}$'),
  last_four text generated always as (right(value, 4)) stored,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type not in ('cnic', 'b_form') or value ~ '^[0-9]{13}$'),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create unique index patient_identifiers_value_idx on public.patient_identifiers (clinic_id, type, value) where active;
create index patient_identifiers_patient_idx on public.patient_identifiers (clinic_id, patient_id);

create table public.patient_consents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  type text not null check (type in ('treatment', 'data_use', 'messages')),
  version text not null check (char_length(btrim(version)) between 1 and 40),
  given boolean not null,
  method text not null check (method in ('verbal', 'written', 'digital')),
  recorded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index patient_consents_patient_idx on public.patient_consents (clinic_id, patient_id, created_at desc);

-- Medical background. Entries are never rewritten: a mistake is marked
-- entered_in_error and recorded again.
create table public.patient_medical_history (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  category text not null check (category in ('condition', 'surgery', 'family', 'social', 'immunisation', 'other')),
  description text not null check (char_length(btrim(description)) between 2 and 500),
  onset text check (char_length(onset) <= 60),
  status text not null default 'active' check (status in ('active', 'resolved', 'entered_in_error')),
  recorded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index patient_medical_history_patient_idx on public.patient_medical_history (clinic_id, patient_id);

create table public.allergies (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  substance text not null check (char_length(btrim(substance)) between 2 and 120),
  reaction text check (char_length(reaction) <= 300),
  severity text not null check (severity in ('mild', 'moderate', 'severe', 'unknown')),
  status text not null default 'active' check (status in ('active', 'resolved', 'entered_in_error')),
  recorded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index allergies_patient_idx on public.allergies (clinic_id, patient_id);

create table public.patient_medications (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  dosage text check (char_length(dosage) <= 200),
  started_on date,
  stopped_on date,
  status text not null default 'active' check (status in ('active', 'stopped', 'entered_in_error')),
  recorded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (stopped_on >= started_on),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index patient_medications_patient_idx on public.patient_medications (clinic_id, patient_id);

create table public.data_access_logs (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  actor_id uuid not null,
  resource_type text not null check (resource_type in ('medical_history', 'identifier', 'document')),
  resource_id uuid,
  created_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index data_access_logs_clinic_idx on public.data_access_logs (clinic_id, created_at desc);
create index data_access_logs_patient_idx on public.data_access_logs (clinic_id, patient_id);

do $$
declare t text;
begin
  foreach t in array array['patients', 'patient_contacts', 'patient_identifiers', 'patient_consents',
                           'patient_medical_history', 'allergies', 'patient_medications', 'data_access_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  foreach t in array array['patients', 'patient_contacts', 'patient_identifiers',
                           'patient_medical_history', 'allergies', 'patient_medications'] loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function private.set_updated_at()', t);
    execute format('create trigger prevent_clinic_change before update on public.%I
                    for each row execute function private.prevent_clinic_change()', t);
    execute format('create trigger audit_insert after insert on public.%I
                    for each row execute function private.audit_insert()', t);
    execute format('create trigger audit_update after update on public.%I
                    for each row execute function private.audit_update()', t);
  end loop;
  foreach t in array array['patient_consents', 'data_access_logs'] loop
    execute format('create trigger append_only before update or delete on public.%I
                    for each row execute function private.reject_change()', t);
    execute format('create trigger append_only_truncate before truncate on public.%I
                    for each statement execute function private.reject_change()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Policies. Registering a patient goes through register_patient.
-- ---------------------------------------------------------------------------
grant execute on function private.clinics_with_permission(text) to authenticated;

grant select on public.patients to authenticated;
grant update (full_name, gender, date_of_birth, dob_is_estimated, phone_e164, email, address, city, status)
  on public.patients to authenticated;
create policy patients_select on public.patients for select to authenticated
  using (clinic_id in (select private.clinics_with_permission('patients.read')));
create policy patients_update on public.patients for update to authenticated
  using (clinic_id in (select private.clinics_with_permission('patients.update')))
  with check (clinic_id in (select private.clinics_with_permission('patients.update')));

grant select on public.patient_contacts to authenticated;
grant insert (clinic_id, patient_id, name, relationship, phone_e164, is_emergency, is_guardian)
  on public.patient_contacts to authenticated;
grant update (name, relationship, phone_e164, is_emergency, is_guardian, active) on public.patient_contacts to authenticated;

grant select (id, clinic_id, patient_id, type, last_four, active, created_at) on public.patient_identifiers to authenticated;
grant insert (clinic_id, patient_id, type, value) on public.patient_identifiers to authenticated;
grant update (active) on public.patient_identifiers to authenticated;

grant select on public.patient_consents to authenticated;
grant insert (clinic_id, patient_id, type, version, given, method) on public.patient_consents to authenticated;

grant select on public.patient_medical_history, public.allergies, public.patient_medications to authenticated;
grant insert (clinic_id, patient_id, category, description, onset) on public.patient_medical_history to authenticated;
grant insert (clinic_id, patient_id, substance, reaction, severity) on public.allergies to authenticated;
grant insert (clinic_id, patient_id, name, dosage, started_on) on public.patient_medications to authenticated;
grant update (status) on public.patient_medical_history, public.allergies to authenticated;
grant update (status, stopped_on) on public.patient_medications to authenticated;

do $$
declare r record;
begin
  for r in select * from (values
    ('patient_contacts', 'patients.read', 'patients.update', true),
    ('patient_identifiers', 'patients.read', 'patients.update', true),
    ('patient_consents', 'patients.read', 'patients.update', false),
    ('patient_medical_history', 'consultations.read', 'consultations.create', true),
    ('allergies', 'consultations.read', 'consultations.create', true),
    ('patient_medications', 'consultations.read', 'consultations.create', true)
  ) as x (tbl, read_key, write_key, can_update) loop
    execute format('create policy %I on public.%I for select to authenticated
      using (clinic_id in (select private.clinics_with_permission(%L)))', r.tbl || '_select', r.tbl, r.read_key);
    execute format('create policy %I on public.%I for insert to authenticated
      with check (clinic_id in (select private.clinics_with_permission(%L)))', r.tbl || '_insert', r.tbl, r.write_key);
    if r.can_update then
      execute format('create policy %I on public.%I for update to authenticated
        using (clinic_id in (select private.clinics_with_permission(%L)))
        with check (clinic_id in (select private.clinics_with_permission(%L)))',
        r.tbl || '_update', r.tbl, r.write_key, r.write_key);
    end if;
  end loop;
end $$;

grant select on public.data_access_logs to authenticated;
create policy data_access_logs_select on public.data_access_logs for select to authenticated
  using (clinic_id in (select private.clinics_with_permission('audit.read')));

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Names of everyone who has worked here, for doctor lists and "recorded by".
create function public.list_clinic_people(p_clinic_id uuid)
returns table (user_id uuid, full_name text, is_active_doctor boolean, specialty text)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, coalesce(nullif(btrim(p.full_name), ''), 'Unnamed'),
    m.status = 'active' and coalesce(d.active, false), s.name
  from public.clinic_members m
  join public.profiles p on p.id = m.user_id
  left join public.doctor_profiles d on d.clinic_id = m.clinic_id and d.user_id = m.user_id
  left join public.medical_specialties s on s.id = d.specialty_id
  where m.clinic_id = p_clinic_id and private.is_active_member(p_clinic_id)
  order by 2;
$$;

create function private.next_number(p_clinic_id uuid, p_kind text, p_prefix text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_number bigint;
begin
  update public.clinic_counters set next_value = next_value + 1
  where clinic_id = p_clinic_id and kind = p_kind returning next_value - 1 into strict v_number;
  return p_prefix || lpad(v_number::text, greatest(6, length(v_number::text)), '0');
end $$;

create function public.register_patient(
  p_clinic_id uuid, p_full_name text, p_gender text, p_date_of_birth date, p_dob_is_estimated boolean,
  p_phone_e164 text, p_email text, p_address text, p_city text, p_cnic text
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  perform private.require_permission(p_clinic_id, 'patients.create');
  insert into public.patients (clinic_id, patient_number, full_name, gender, date_of_birth, dob_is_estimated,
    phone_e164, email, address, city)
  values (p_clinic_id, private.next_number(p_clinic_id, 'patient', 'P-'), btrim(p_full_name), p_gender,
    p_date_of_birth, p_dob_is_estimated, nullif(p_phone_e164, ''), nullif(btrim(p_email), ''),
    nullif(btrim(p_address), ''), nullif(btrim(p_city), ''))
  returning id into v_id;
  if nullif(p_cnic, '') is not null then
    begin
      insert into public.patient_identifiers (clinic_id, patient_id, type, value) values (p_clinic_id, v_id, 'cnic', p_cnic);
    exception when unique_violation then
      raise exception 'IDENTIFIER_TAKEN' using errcode = 'P0001';
    end;
  end if;
  return v_id;
end $$;

-- Suggests records that may be the same person. Never merges anything.
create function public.find_duplicate_patients(p_clinic_id uuid, p_full_name text, p_phone_e164 text, p_cnic text)
returns table (id uuid, patient_number text, full_name text, date_of_birth date, phone_e164 text, status text, matched_on text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'patients.read');
  return query
  select x.id, x.patient_number, x.full_name, x.date_of_birth, x.phone_e164, x.status, x.matched
  from (
    select p.*, case
        when exists (select 1 from public.patient_identifiers i where i.clinic_id = p.clinic_id and i.patient_id = p.id
                     and i.active and i.type = 'cnic' and i.value = p_cnic) then 'cnic'
        when p.phone_e164 = p_phone_e164 then 'phone'
        when extensions.similarity(p.full_name, p_full_name) >= 0.6 then 'name'
      end as matched
    from public.patients p where p.clinic_id = p_clinic_id
  ) x
  where x.matched is not null
  order by array_position(array['cnic', 'phone', 'name'], x.matched), extensions.similarity(x.full_name, p_full_name) desc, x.id
  limit 5;
end $$;

create function private.patients_with_identifier(p_clinic_id uuid, p_value text)
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select i.patient_id from public.patient_identifiers i
  where i.clinic_id = p_clinic_id and i.active and i.value = p_value
    and private.has_permission(p_clinic_id, 'patients.read');
$$;
grant execute on function private.patients_with_identifier(uuid, text) to authenticated;

-- Runs as the caller, so Row Level Security applies.
create function public.search_patients(p_clinic_id uuid, p_query text, p_status text, p_limit integer, p_offset integer)
returns table (id uuid, patient_number text, full_name text, gender text, date_of_birth date, dob_is_estimated boolean,
  phone_e164 text, city text, status text, total bigint)
language sql stable set search_path = ''
as $$
  with q as (
    select btrim(p_query) as term,
      '%' || replace(regexp_replace(btrim(p_query), '([\\%_])', '\\\1', 'g'), ' ', '%') || '%' as pattern,
      case when p_query ~ '^[-+0-9 ()]+$' then ltrim(regexp_replace(p_query, '\D', '', 'g'), '0') else '' end as digits,
      regexp_replace(p_query, '\D', '', 'g') as all_digits
  )
  select p.id, p.patient_number, p.full_name, p.gender, p.date_of_birth, p.dob_is_estimated,
    p.phone_e164, p.city, p.status, count(*) over ()
  from public.patients p cross join q
  where p.clinic_id = p_clinic_id
    and (p_status = 'all' or p.status = p_status)
    and (q.term = ''
      or p.full_name ilike q.pattern
      or p.patient_number = upper(q.term)
      or (q.digits <> '' and ltrim(substr(p.patient_number, 3), '0') = q.digits)
      or (length(q.digits) >= 4 and p.phone_e164 like '%' || q.digits || '%')
      or (length(q.all_digits) = 13 and p.id in (select private.patients_with_identifier(p_clinic_id, q.all_digits))))
  order by case when q.term = '' then p.created_at end desc nulls last, p.full_name, p.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;

create function private.record_access(p_clinic_id uuid, p_patient_id uuid, p_type text, p_resource_id uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.data_access_logs (clinic_id, patient_id, actor_id, resource_type, resource_id)
  values (p_clinic_id, p_patient_id, (select private.current_user_id()), p_type, p_resource_id);
$$;

create function public.log_medical_history_view(p_clinic_id uuid, p_patient_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'consultations.read');
  -- One visit to the page can load it several times, for example after adding an entry.
  if not exists (
    select 1 from public.data_access_logs l
    where l.clinic_id = p_clinic_id and l.patient_id = p_patient_id and l.actor_id = (select private.current_user_id())
      and l.resource_type = 'medical_history' and l.created_at > now() - interval '5 minutes'
  ) then
    perform private.record_access(p_clinic_id, p_patient_id, 'medical_history', null);
  end if;
end $$;

create function public.reveal_patient_identifier(p_clinic_id uuid, p_identifier_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_row public.patient_identifiers;
begin
  perform private.require_permission(p_clinic_id, 'patients.read');
  select * into v_row from public.patient_identifiers where clinic_id = p_clinic_id and id = p_identifier_id;
  if not found then raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.record_access(p_clinic_id, v_row.patient_id, 'identifier', v_row.id);
  return v_row.value;
end $$;

revoke execute on function
  public.list_clinic_people(uuid),
  public.register_patient(uuid, text, text, date, boolean, text, text, text, text, text),
  public.find_duplicate_patients(uuid, text, text, text),
  public.search_patients(uuid, text, text, integer, integer),
  public.log_medical_history_view(uuid, uuid),
  public.reveal_patient_identifier(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.list_clinic_people(uuid),
  public.register_patient(uuid, text, text, date, boolean, text, text, text, text, text),
  public.find_duplicate_patients(uuid, text, text, text),
  public.search_patients(uuid, text, text, integer, integer),
  public.log_medical_history_view(uuid, uuid),
  public.reveal_patient_identifier(uuid, uuid)
to authenticated;
revoke execute on function
  private.next_number(uuid, text, text), private.record_access(uuid, uuid, text, uuid),
  private.clinics_with_permission(text), private.patients_with_identifier(uuid, text)
from public, anon;
