-- Phase 4: consultations, notes, vitals, diagnoses, signing and amendments.
--
-- What a note says can be read only through open_consultation and
-- list_patient_visits, which record who looked. The tables behind them have Row
-- Level Security, no policies and no grants, so the Data API returns nothing.

create table public.clinical_templates (
  id uuid primary key default gen_random_uuid(),
  -- Null for the ones MediDesk supplies.
  clinic_id uuid references public.clinics (id) on delete restrict,
  template_key text not null check (template_key ~ '^[a-z][a-z0-9_]{1,59}$'),
  version integer not null check (version > 0),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  schema jsonb not null check (jsonb_typeof(schema) = 'object'),
  created_at timestamptz not null default now(),
  unique nulls not distinct (clinic_id, template_key, version)
);
insert into public.clinical_templates (template_key, version, name, schema) values
  ('soap', 1, 'SOAP note', '{"sections": ["chief_complaint", "subjective", "objective", "assessment", "plan", "follow_up"]}');

-- Proves that a consultation and its appointment are about the same patient.
alter table public.appointments add constraint appointments_patient_key unique (clinic_id, patient_id, id);

create table public.consultations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  doctor_id uuid not null,
  appointment_id uuid,
  -- The exact version the note was written with.
  template_id uuid not null references public.clinical_templates (id) on delete restrict,
  status text not null default 'open' check (status in ('open', 'completed', 'cancelled')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  cancelled_reason text check (char_length(cancelled_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, patient_id, id),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict,
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict,
  foreign key (clinic_id, patient_id, appointment_id) references public.appointments (clinic_id, patient_id, id) on delete restrict
);
create index consultations_patient_idx on public.consultations (clinic_id, patient_id, started_at desc);
create index consultations_doctor_idx on public.consultations (clinic_id, doctor_id, started_at desc);
create index consultations_appointment_idx on public.consultations (clinic_id, patient_id, appointment_id);
create index consultations_template_idx on public.consultations (template_id);
create unique index consultations_one_per_appointment_idx on public.consultations (clinic_id, appointment_id) where status <> 'cancelled';

create table public.clinical_notes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  consultation_id uuid not null,
  chief_complaint text not null default '' check (char_length(chief_complaint) <= 500),
  subjective text not null default '' check (char_length(subjective) <= 10000),
  objective text not null default '' check (char_length(objective) <= 10000),
  assessment text not null default '' check (char_length(assessment) <= 10000),
  plan text not null default '' check (char_length(plan) <= 10000),
  follow_up text not null default '' check (char_length(follow_up) <= 500),
  -- Grows with every save, so two open tabs cannot overwrite each other.
  revision integer not null default 1,
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, consultation_id),
  foreign key (clinic_id, consultation_id) references public.consultations (clinic_id, id) on delete restrict
);

-- Version 1 is what was signed. Each correction adds another.
create table public.clinical_note_versions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  consultation_id uuid not null,
  version integer not null check (version > 0),
  content jsonb not null,
  reason text check (char_length(btrim(reason)) between 5 and 500),
  author_id uuid not null,
  -- As it was that day. Names can change later.
  author_name text not null,
  created_at timestamptz not null default now(),
  unique (clinic_id, consultation_id, version),
  check ((version = 1) = (reason is null)),
  foreign key (clinic_id, consultation_id) references public.clinical_notes (clinic_id, consultation_id) on delete restrict,
  foreign key (clinic_id, author_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict
);
create index clinical_note_versions_author_idx on public.clinical_note_versions (clinic_id, author_id);

create table public.vitals (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  consultation_id uuid not null,
  type text not null check (type in ('systolic', 'diastolic', 'pulse', 'temperature', 'respiratory_rate', 'oxygen_saturation', 'weight', 'height', 'blood_glucose')),
  value numeric(6, 2) not null check (value > 0),
  -- Each measurement has one unit, so values can always be compared.
  unit text not null generated always as (case type
    when 'systolic' then 'mmHg' when 'diastolic' then 'mmHg' when 'pulse' then '/min' when 'temperature' then '°F'
    when 'respiratory_rate' then '/min' when 'oxygen_saturation' then '%' when 'weight' then 'kg' when 'height' then 'cm'
    else 'mg/dL' end) stored,
  created_at timestamptz not null default now(),
  unique (clinic_id, consultation_id, type),
  foreign key (clinic_id, patient_id, consultation_id) references public.consultations (clinic_id, patient_id, id) on delete restrict
);
create index vitals_patient_idx on public.vitals (clinic_id, patient_id, consultation_id);

create table public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  consultation_id uuid not null,
  sort_order integer not null,
  description text not null check (char_length(btrim(description)) between 2 and 300),
  code text not null default '' check (char_length(code) <= 20),
  status text not null check (status in ('provisional', 'confirmed', 'ruled_out')),
  created_at timestamptz not null default now(),
  unique (clinic_id, consultation_id, sort_order),
  foreign key (clinic_id, patient_id, consultation_id) references public.consultations (clinic_id, patient_id, id) on delete restrict
);
create index diagnoses_patient_idx on public.diagnoses (clinic_id, patient_id, consultation_id);

alter table public.data_access_logs drop constraint data_access_logs_resource_type_check;
alter table public.data_access_logs add constraint data_access_logs_resource_type_check
  check (resource_type in ('medical_history', 'identifier', 'document', 'consultation', 'prescription'));

-- ---------------------------------------------------------------------------
-- Freezing. These also stop the service role and future functions.
-- ---------------------------------------------------------------------------
create function private.freeze_finished_consultation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or old.status <> 'open' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  if (new.patient_id, new.doctor_id, new.template_id) is distinct from (old.patient_id, old.doctor_id, old.template_id) then
    raise exception 'consultation identity cannot change' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger freeze_signed before update or delete on public.consultations
  for each row execute function private.freeze_finished_consultation();

create function private.freeze_signed_note()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or old.signed_at is not null then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger freeze_signed before update or delete on public.clinical_notes
  for each row execute function private.freeze_signed_note();

create function private.freeze_note_details()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.clinical_notes n where n.signed_at is not null
      and ((tg_op <> 'INSERT' and n.clinic_id = old.clinic_id and n.consultation_id = old.consultation_id)
        or (tg_op <> 'DELETE' and n.clinic_id = new.clinic_id and n.consultation_id = new.consultation_id))
  ) then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger freeze_signed before insert or update or delete on public.vitals
  for each row execute function private.freeze_note_details();
create trigger freeze_signed before insert or update or delete on public.diagnoses
  for each row execute function private.freeze_note_details();

do $$
declare t text;
begin
  foreach t in array array['clinical_templates', 'consultations', 'clinical_notes', 'clinical_note_versions', 'vitals', 'diagnoses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('create trigger no_truncate before truncate on public.%I for each statement execute function private.reject_change()', t);
  end loop;
  foreach t in array array['consultations', 'clinical_notes'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger prevent_clinic_change before update on public.%I for each row execute function private.prevent_clinic_change()', t);
  end loop;
  foreach t in array array['clinical_templates', 'clinical_note_versions'] loop
    execute format('create trigger append_only before update or delete on public.%I for each row execute function private.reject_change()', t);
  end loop;
end $$;

-- Who saw whom and when, without anything the note says.
grant select on public.consultations to authenticated;
create policy consultations_select on public.consultations for select to authenticated
  using (clinic_id in (select private.clinics_with_permission('consultations.read')));
grant select on public.clinical_templates to authenticated;
create policy clinical_templates_select on public.clinical_templates for select to authenticated
  using (clinic_id is null or clinic_id in (select private.clinics_with_permission('consultations.read')));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Signing and writing need a doctor, not only a permission.
create function private.require_doctor(p_clinic_id uuid)
returns uuid language plpgsql stable security definer set search_path = ''
as $$
declare v_user uuid := private.current_user_id();
begin
  if not exists (
    select 1 from public.doctor_profiles d where d.clinic_id = p_clinic_id and d.user_id = v_user and d.active
  ) then raise exception 'NOT_A_DOCTOR' using errcode = 'P0001'; end if;
  return v_user;
end $$;

create function private.person_name(p_user_id uuid)
returns text language sql stable security definer set search_path = ''
as $$ select coalesce((select nullif(btrim(p.full_name), '') from public.profiles p where p.id = p_user_id), 'Unnamed'); $$;

-- Reloading a page is one view, not many.
create function private.record_view(p_clinic_id uuid, p_patient_id uuid, p_type text, p_resource_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.data_access_logs l
    where l.clinic_id = p_clinic_id and l.patient_id = p_patient_id and l.actor_id = (select private.current_user_id())
      and l.resource_type = p_type and l.resource_id is not distinct from p_resource_id and l.created_at > now() - interval '5 minutes'
  ) then
    perform private.record_access(p_clinic_id, p_patient_id, p_type, p_resource_id);
  end if;
end $$;

-- Locks a consultation that belongs to the calling doctor.
create function private.lock_own_consultation(p_clinic_id uuid, p_id uuid)
returns public.consultations language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations; v_doctor uuid := private.require_doctor(p_clinic_id);
begin
  select * into v_row from public.consultations where clinic_id = p_clinic_id and id = p_id for update;
  if not found then raise exception 'CONSULTATION_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_row.doctor_id <> v_doctor then raise exception 'NOT_YOUR_RECORD' using errcode = 'P0001'; end if;
  return v_row;
end $$;

-- The current draft, in the same shape as a stored version.
create function private.note_content(p_clinic_id uuid, p_consultation_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'note', jsonb_build_object('chief_complaint', n.chief_complaint, 'subjective', n.subjective, 'objective', n.objective,
      'assessment', n.assessment, 'plan', n.plan, 'follow_up', n.follow_up),
    'vitals', coalesce((select jsonb_object_agg(v.type, trim_scale(v.value)) from public.vitals v
      where v.clinic_id = n.clinic_id and v.consultation_id = n.consultation_id), '{}'::jsonb),
    'diagnoses', coalesce((select jsonb_agg(jsonb_build_object('description', d.description, 'code', d.code, 'status', d.status) order by d.sort_order)
      from public.diagnoses d where d.clinic_id = n.clinic_id and d.consultation_id = n.consultation_id), '[]'::jsonb))
  from public.clinical_notes n where n.clinic_id = p_clinic_id and n.consultation_id = p_consultation_id;
$$;

create function private.note_is_empty(p_content jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select not exists (select 1 from jsonb_each_text(p_content -> 'note') f where btrim(f.value) <> '')
    and jsonb_array_length(p_content -> 'diagnoses') = 0;
$$;

create function private.write_note(p_consultation public.consultations, p_content jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_note jsonb := p_content -> 'note';
begin
  if jsonb_array_length(p_content -> 'diagnoses') > 20 then raise exception 'too many diagnoses' using errcode = '22023'; end if;
  update public.clinical_notes set
    chief_complaint = coalesce(v_note ->> 'chief_complaint', ''), subjective = coalesce(v_note ->> 'subjective', ''),
    objective = coalesce(v_note ->> 'objective', ''), assessment = coalesce(v_note ->> 'assessment', ''),
    plan = coalesce(v_note ->> 'plan', ''), follow_up = coalesce(v_note ->> 'follow_up', ''), revision = revision + 1
  where clinic_id = p_consultation.clinic_id and consultation_id = p_consultation.id;
  delete from public.vitals where clinic_id = p_consultation.clinic_id and consultation_id = p_consultation.id;
  insert into public.vitals (clinic_id, patient_id, consultation_id, type, value)
  select p_consultation.clinic_id, p_consultation.patient_id, p_consultation.id, v.key, v.value::numeric
  from jsonb_each_text(p_content -> 'vitals') v;
  delete from public.diagnoses where clinic_id = p_consultation.clinic_id and consultation_id = p_consultation.id;
  insert into public.diagnoses (clinic_id, patient_id, consultation_id, sort_order, description, code, status)
  select p_consultation.clinic_id, p_consultation.patient_id, p_consultation.id, d.n, btrim(d.item ->> 'description'),
    coalesce(btrim(d.item ->> 'code'), ''), d.item ->> 'status'
  from jsonb_array_elements(p_content -> 'diagnoses') with ordinality as d (item, n);
end $$;

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

-- Continues the visit if there is one: links today's appointment and moves the queue on.
-- Repeating the request returns the same consultation.
create function public.start_consultation(p_clinic_id uuid, p_patient_id uuid, p_appointment_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_doctor uuid; v_id uuid; v_status text; v_appointment public.appointments; v_appointment_id uuid := p_appointment_id; v_entry uuid;
  v_zone text := private.clinic_timezone(p_clinic_id); v_today date := (now() at time zone v_zone)::date;
begin
  perform private.require_permission(p_clinic_id, 'consultations.create');
  v_doctor := private.require_doctor(p_clinic_id);
  select status into v_status from public.patients where clinic_id = p_clinic_id and id = p_patient_id for share;
  if not found then raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_status <> 'active' then raise exception 'PATIENT_NOT_ACTIVE' using errcode = 'P0001'; end if;
  -- A double click must not start two.
  perform pg_advisory_xact_lock(hashtextextended(p_clinic_id::text || v_doctor || p_patient_id, 0));

  if v_appointment_id is null then
    select q.id, q.appointment_id into v_entry, v_appointment_id from public.waiting_queue q
    where q.clinic_id = p_clinic_id and q.doctor_id = v_doctor and q.patient_id = p_patient_id
      and q.service_date = v_today and q.status in ('waiting', 'called', 'in_progress');
  end if;

  if v_appointment_id is not null then
    v_appointment := private.lock_appointment(p_clinic_id, v_appointment_id);
    if v_appointment.patient_id <> p_patient_id then raise exception 'APPOINTMENT_NOT_FOUND' using errcode = 'P0001'; end if;
    if v_appointment.doctor_id <> v_doctor then raise exception 'NOT_YOUR_RECORD' using errcode = 'P0001'; end if;
    select c.id into v_id from public.consultations c
    where c.clinic_id = p_clinic_id and c.appointment_id = v_appointment_id and c.status <> 'cancelled';
    if found then return v_id; end if;
    if v_appointment.status not in ('checked_in', 'in_progress', 'completed') then
      raise exception 'NOT_CHECKED_IN' using errcode = 'P0001';
    end if;
    if v_appointment.status = 'checked_in' then perform private.apply_appointment_status(v_appointment, 'in_progress', null); end if;
  else
    select c.id into v_id from public.consultations c
    where c.clinic_id = p_clinic_id and c.doctor_id = v_doctor and c.patient_id = p_patient_id and c.appointment_id is null
      and c.status = 'open' and (c.started_at at time zone v_zone)::date = v_today
    order by c.started_at desc limit 1;
    if v_entry is not null then
      update public.waiting_queue set status = 'in_progress', called_at = coalesce(called_at, now()), started_at = now()
      where id = v_entry and status in ('waiting', 'called');
    end if;
    if v_id is not null then return v_id; end if;
  end if;

  insert into public.consultations (clinic_id, patient_id, doctor_id, appointment_id, template_id)
  select p_clinic_id, p_patient_id, v_doctor, v_appointment_id, t.id
  from public.clinical_templates t where t.clinic_id is null and t.template_key = 'soap' order by t.version desc limit 1
  returning id into strict v_id;
  insert into public.clinical_notes (clinic_id, consultation_id) values (p_clinic_id, v_id);
  perform private.write_audit(p_clinic_id, 'consultation.started', 'consultations', v_id);
  return v_id;
end $$;

-- Returns the new revision.
create function public.save_consultation_draft(p_clinic_id uuid, p_consultation_id uuid, p_revision integer, p_content jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations; v_revision integer;
begin
  perform private.require_permission(p_clinic_id, 'consultations.create');
  v_row := private.lock_own_consultation(p_clinic_id, p_consultation_id);
  if v_row.status <> 'open' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  select revision into v_revision from public.clinical_notes where clinic_id = p_clinic_id and consultation_id = v_row.id;
  -- The same save again, because its answer never arrived.
  if v_revision = p_revision + 1 and private.note_content(p_clinic_id, v_row.id) = private.checked_content(p_content) then return v_revision; end if;
  if v_revision is distinct from p_revision then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;
  perform private.write_note(v_row, p_content);
  return v_revision + 1;
end $$;

-- p_revision proves that the doctor is signing what is on their screen.
create function public.sign_clinical_note(p_clinic_id uuid, p_consultation_id uuid, p_revision integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations; v_note public.clinical_notes; v_content jsonb; v_appointment public.appointments;
begin
  perform private.require_permission(p_clinic_id, 'consultations.sign');
  v_row := private.lock_own_consultation(p_clinic_id, p_consultation_id);
  if v_row.status <> 'open' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  select * into v_note from public.clinical_notes where clinic_id = p_clinic_id and consultation_id = v_row.id;
  if v_note.revision is distinct from p_revision then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;
  v_content := private.note_content(p_clinic_id, v_row.id);
  if private.note_is_empty(v_content) then raise exception 'NOTE_EMPTY' using errcode = 'P0001'; end if;

  insert into public.clinical_note_versions (clinic_id, consultation_id, version, content, author_id, author_name)
  values (p_clinic_id, v_row.id, 1, v_content, v_row.doctor_id, private.person_name(v_row.doctor_id));
  update public.clinical_notes set signed_at = now() where id = v_note.id;
  update public.consultations set status = 'completed', completed_at = now() where id = v_row.id;

  -- The visit is over, so the waiting room moves on too.
  if v_row.appointment_id is not null then
    v_appointment := private.lock_appointment(p_clinic_id, v_row.appointment_id);
    if v_appointment.status = 'in_progress' then perform private.apply_appointment_status(v_appointment, 'completed', null); end if;
  else
    update public.waiting_queue set status = 'completed', finished_at = now()
    where clinic_id = p_clinic_id and doctor_id = v_row.doctor_id and patient_id = v_row.patient_id
      and appointment_id is null and status = 'in_progress';
  end if;
  perform private.write_audit(p_clinic_id, 'consultation.signed', 'consultations', v_row.id);
end $$;

-- p_version is the version being corrected, so that two corrections cannot cross.
create function public.amend_clinical_note(p_clinic_id uuid, p_consultation_id uuid, p_version integer, p_content jsonb, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations; v_latest public.clinical_note_versions; v_content jsonb;
begin
  perform private.require_permission(p_clinic_id, 'consultations.sign');
  v_row := private.lock_own_consultation(p_clinic_id, p_consultation_id);
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
  select * into v_latest from public.clinical_note_versions
  where clinic_id = p_clinic_id and consultation_id = v_row.id order by version desc limit 1;
  if not found then raise exception 'NOT_SIGNED' using errcode = 'P0001'; end if;
  if v_latest.version is distinct from p_version then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;
  v_content := private.checked_content(p_content);
  if private.note_is_empty(v_content) then raise exception 'NOTE_EMPTY' using errcode = 'P0001'; end if;
  if v_content = v_latest.content then raise exception 'NOTHING_CHANGED' using errcode = 'P0001'; end if;
  insert into public.clinical_note_versions (clinic_id, consultation_id, version, content, reason, author_id, author_name)
  values (p_clinic_id, v_row.id, v_latest.version + 1, v_content, btrim(p_reason), v_row.doctor_id, private.person_name(v_row.doctor_id));
  perform private.write_audit(p_clinic_id, 'consultation.amended', 'consultations', v_row.id, jsonb_build_object('version', v_latest.version + 1));
end $$;

-- Puts a correction into the stored shape, holding it to the same rules as the draft tables.
create function private.checked_content(p_content jsonb)
returns jsonb language plpgsql immutable set search_path = ''
as $$
declare v_note jsonb; v_vitals jsonb; v_diagnoses jsonb;
begin
  select jsonb_object_agg(f.name, coalesce(p_content -> 'note' ->> f.name, '')) into v_note
  from unnest(array['chief_complaint', 'subjective', 'objective', 'assessment', 'plan', 'follow_up']) as f (name);
  select coalesce(jsonb_object_agg(v.key, trim_scale(v.value::numeric(6, 2))), '{}'::jsonb) into v_vitals
  from jsonb_each_text(p_content -> 'vitals') v;
  select coalesce(jsonb_agg(jsonb_build_object('description', btrim(d.item ->> 'description'), 'code', coalesce(btrim(d.item ->> 'code'), ''),
    'status', d.item ->> 'status') order by d.n), '[]'::jsonb) into v_diagnoses
  from jsonb_array_elements(p_content -> 'diagnoses') with ordinality as d (item, n);
  if exists (select 1 from jsonb_each_text(v_note) f
      where char_length(f.value) > case when f.key in ('chief_complaint', 'follow_up') then 500 else 10000 end)
    or exists (select 1 from jsonb_each_text(v_vitals) v where v.value::numeric <= 0 or v.key not in
      ('systolic', 'diastolic', 'pulse', 'temperature', 'respiratory_rate', 'oxygen_saturation', 'weight', 'height', 'blood_glucose'))
    or jsonb_array_length(v_diagnoses) > 20
    or exists (select 1 from jsonb_array_elements(v_diagnoses) d where char_length(coalesce(d ->> 'description', '')) not between 2 and 300
      or char_length(d ->> 'code') > 20 or coalesce(d ->> 'status', '') not in ('provisional', 'confirmed', 'ruled_out'))
  then raise exception 'invalid note' using errcode = '22023'; end if;
  return jsonb_build_object('note', v_note, 'vitals', v_vitals, 'diagnoses', v_diagnoses);
end $$;

revoke execute on function
  private.freeze_finished_consultation(), private.freeze_signed_note(), private.freeze_note_details(),
  private.require_doctor(uuid), private.person_name(uuid), private.record_view(uuid, uuid, text, uuid),
  private.lock_own_consultation(uuid, uuid), private.note_content(uuid, uuid), private.note_is_empty(jsonb),
  private.write_note(public.consultations, jsonb), private.checked_content(jsonb),
  public.start_consultation(uuid, uuid, uuid), public.save_consultation_draft(uuid, uuid, integer, jsonb),
  public.sign_clinical_note(uuid, uuid, integer), public.amend_clinical_note(uuid, uuid, integer, jsonb, text)
from public, anon, authenticated;
grant execute on function
  public.start_consultation(uuid, uuid, uuid), public.save_consultation_draft(uuid, uuid, integer, jsonb),
  public.sign_clinical_note(uuid, uuid, integer), public.amend_clinical_note(uuid, uuid, integer, jsonb, text)
to authenticated;
