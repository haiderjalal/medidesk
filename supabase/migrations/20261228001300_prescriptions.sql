-- Phase 4: prescriptions, the clinic's medicine list and saved sets.
--
-- Prescriptions follow the same rule as notes: their content is read only through
-- functions that record who looked. A signed one can only be voided and replaced.

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  strength text not null default '' check (char_length(strength) <= 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index medications_name_idx on public.medications (clinic_id, lower(btrim(name)), lower(btrim(strength))) where active;
create index medications_clinic_idx on public.medications (clinic_id);

create table public.prescription_templates (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  active boolean not null default true,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index prescription_templates_name_idx on public.prescription_templates (clinic_id, lower(btrim(name))) where active;
create index prescription_templates_clinic_idx on public.prescription_templates (clinic_id);

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  consultation_id uuid not null,
  doctor_id uuid not null,
  status text not null default 'draft' check (status in ('draft', 'signed', 'voided', 'discarded')),
  -- Given when signed, so numbers have no gaps.
  number text,
  advice text not null default '' check (char_length(advice) <= 1000),
  revision integer not null default 1,
  -- What is printed besides the medicines, as it was on signing: doctor, clinic, patient, allergy warnings and the reason given.
  issued jsonb,
  signed_at timestamptz,
  voided_at timestamptz,
  void_reason text check (char_length(void_reason) <= 500),
  replaces_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, number),
  check ((status in ('signed', 'voided')) = (number is not null and issued is not null and signed_at is not null)),
  check ((status = 'voided') = (voided_at is not null and void_reason is not null)),
  foreign key (clinic_id, patient_id, consultation_id) references public.consultations (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict,
  foreign key (clinic_id, replaces_id) references public.prescriptions (clinic_id, id) on delete restrict
);
create index prescriptions_consultation_idx on public.prescriptions (clinic_id, patient_id, consultation_id);
create index prescriptions_doctor_idx on public.prescriptions (clinic_id, doctor_id);
create index prescriptions_replaces_idx on public.prescriptions (clinic_id, replaces_id);
create unique index prescriptions_one_draft_idx on public.prescriptions (clinic_id, consultation_id) where status = 'draft';

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  prescription_id uuid not null,
  sort_order integer not null,
  medicine text not null check (char_length(btrim(medicine)) between 2 and 120),
  strength text not null default '' check (char_length(strength) <= 60),
  dose text not null default '' check (char_length(dose) <= 80),
  frequency text not null default '' check (char_length(frequency) <= 80),
  duration text not null default '' check (char_length(duration) <= 60),
  quantity text not null default '' check (char_length(quantity) <= 40),
  instructions text not null default '' check (char_length(instructions) <= 300),
  unique (clinic_id, prescription_id, sort_order),
  foreign key (clinic_id, prescription_id) references public.prescriptions (clinic_id, id) on delete restrict
);

-- ---------------------------------------------------------------------------
-- Freezing
-- ---------------------------------------------------------------------------
create function private.freeze_prescription()
returns trigger language plpgsql set search_path = ''
as $$
declare v_kept text[] := array['status', 'voided_at', 'void_reason', 'updated_at'];
begin
  if tg_op = 'DELETE' or old.status in ('voided', 'discarded') then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  if old.status = 'signed' and (new.status <> 'voided' or to_jsonb(new) - v_kept <> to_jsonb(old) - v_kept) then
    raise exception 'RECORD_SIGNED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger freeze_signed before update or delete on public.prescriptions
  for each row execute function private.freeze_prescription();

create function private.freeze_prescription_items()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.prescriptions p where p.status <> 'draft'
      and ((tg_op <> 'INSERT' and p.clinic_id = old.clinic_id and p.id = old.prescription_id)
        or (tg_op <> 'DELETE' and p.clinic_id = new.clinic_id and p.id = new.prescription_id))
  ) then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger freeze_signed before insert or update or delete on public.prescription_items
  for each row execute function private.freeze_prescription_items();

do $$
declare t text;
begin
  foreach t in array array['medications', 'prescription_templates', 'prescriptions', 'prescription_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  foreach t in array array['prescriptions', 'prescription_items'] loop
    execute format('create trigger no_truncate before truncate on public.%I for each statement execute function private.reject_change()', t);
  end loop;
  foreach t in array array['medications', 'prescription_templates', 'prescriptions'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
    execute format('create trigger prevent_clinic_change before update on public.%I for each row execute function private.prevent_clinic_change()', t);
  end loop;
  foreach t in array array['medications', 'prescription_templates'] loop
    execute format('create trigger audit_insert after insert on public.%I for each row execute function private.audit_insert()', t);
    execute format('create trigger audit_update after update on public.%I for each row execute function private.audit_update()', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant update (active) on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (clinic_id in (select private.clinics_with_permission(''prescriptions.read'')))', t || '_select', t);
    execute format('create policy %I on public.%I for update to authenticated
      using (clinic_id in (select private.clinics_with_permission(''prescriptions.create'')))
      with check (clinic_id in (select private.clinics_with_permission(''prescriptions.create'')))', t || '_update', t);
  end loop;
end $$;
grant insert (clinic_id, name, strength) on public.medications to authenticated;
create policy medications_insert on public.medications for insert to authenticated
  with check (clinic_id in (select private.clinics_with_permission('prescriptions.create')));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.checked_items(p_items jsonb)
returns table (sort_order integer, medicine text, strength text, dose text, frequency text, duration text, quantity text, instructions text)
language plpgsql immutable set search_path = ''
as $$
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 30 then
    raise exception 'invalid items' using errcode = '22023';
  end if;
  return query
  select x.n::integer, btrim(x.item ->> 'medicine'), coalesce(btrim(x.item ->> 'strength'), ''), coalesce(btrim(x.item ->> 'dose'), ''),
    coalesce(btrim(x.item ->> 'frequency'), ''), coalesce(btrim(x.item ->> 'duration'), ''), coalesce(btrim(x.item ->> 'quantity'), ''),
    coalesce(btrim(x.item ->> 'instructions'), '')
  from jsonb_array_elements(p_items) with ordinality as x (item, n);
end $$;

create function private.items_as_json(p_items jsonb)
returns jsonb language sql immutable set search_path = ''
as $$ select coalesce(jsonb_agg(to_jsonb(i) - 'sort_order' order by i.sort_order), '[]'::jsonb) from private.checked_items(p_items) i; $$;

create function private.prescription_items_json(p_clinic_id uuid, p_prescription_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('medicine', i.medicine, 'strength', i.strength, 'dose', i.dose, 'frequency', i.frequency,
    'duration', i.duration, 'quantity', i.quantity, 'instructions', i.instructions) order by i.sort_order), '[]'::jsonb)
  from public.prescription_items i where i.clinic_id = p_clinic_id and i.prescription_id = p_prescription_id;
$$;

-- Words that say nothing about which medicine it is.
create function private.medicine_words(p_text text)
returns setof text language sql immutable set search_path = ''
as $$
  select w from regexp_split_to_table(lower(p_text), '[^[:alnum:]]+') w
  where char_length(w) >= 4 and w <> all (array['tablet', 'tablets', 'capsule', 'capsules', 'syrup', 'injection', 'cream', 'drops', 'ointment',
    'suspension', 'drug', 'drugs', 'medicine', 'medicines', 'allergy', 'acid', 'sodium', 'oral', 'forte', 'plus', 'with', 'from']);
$$;

-- Compares names only, allowing for small spelling differences. It does not know which
-- medicines are related, so an empty answer never means that a prescription is safe.
create function private.allergy_matches(p_clinic_id uuid, p_prescription_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('medicine', m.medicine, 'substance', m.substance, 'severity', m.severity, 'reaction', m.reaction)
    order by m.sort_order, m.substance), '[]'::jsonb)
  from (
    select distinct i.sort_order, i.medicine, a.substance, a.severity, coalesce(a.reaction, '') as reaction
    from public.prescriptions p
    join public.prescription_items i on i.clinic_id = p.clinic_id and i.prescription_id = p.id
    join public.allergies a on a.clinic_id = p.clinic_id and a.patient_id = p.patient_id and a.status = 'active'
    where p.clinic_id = p_clinic_id and p.id = p_prescription_id
      and (lower(btrim(i.medicine)) = lower(btrim(a.substance)) or exists (
        select 1 from private.medicine_words(i.medicine) mw, private.medicine_words(a.substance) aw
        where mw = aw or extensions.similarity(mw, aw) >= 0.5))
  ) m;
$$;

create function private.lock_own_prescription(p_clinic_id uuid, p_id uuid)
returns public.prescriptions language plpgsql security definer set search_path = ''
as $$
declare v_row public.prescriptions; v_doctor uuid := private.require_doctor(p_clinic_id);
begin
  select * into v_row from public.prescriptions where clinic_id = p_clinic_id and id = p_id for update;
  if not found then raise exception 'PRESCRIPTION_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_row.doctor_id <> v_doctor then raise exception 'NOT_YOUR_RECORD' using errcode = 'P0001'; end if;
  return v_row;
end $$;

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

-- Also allowed after the note is signed. Returns the open draft if there already is one.
create function public.create_prescription(p_clinic_id uuid, p_consultation_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_consultation public.consultations; v_id uuid;
begin
  perform private.require_permission(p_clinic_id, 'prescriptions.create');
  v_consultation := private.lock_own_consultation(p_clinic_id, p_consultation_id);
  if v_consultation.status = 'cancelled' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  select id into v_id from public.prescriptions where clinic_id = p_clinic_id and consultation_id = v_consultation.id and status = 'draft';
  if found then return v_id; end if;
  insert into public.prescriptions (clinic_id, patient_id, consultation_id, doctor_id)
  values (p_clinic_id, v_consultation.patient_id, v_consultation.id, v_consultation.doctor_id) returning id into v_id;
  return v_id;
end $$;

create function private.write_items(p_prescription public.prescriptions, p_items jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.prescription_items where clinic_id = p_prescription.clinic_id and prescription_id = p_prescription.id;
  insert into public.prescription_items (clinic_id, prescription_id, sort_order, medicine, strength, dose, frequency, duration, quantity, instructions)
  select p_prescription.clinic_id, p_prescription.id, i.* from private.checked_items(p_items) i;
end $$;

-- Returns the new revision and any allergy warnings.
create function public.save_prescription_draft(p_clinic_id uuid, p_prescription_id uuid, p_revision integer, p_advice text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_row public.prescriptions;
begin
  perform private.require_permission(p_clinic_id, 'prescriptions.create');
  v_row := private.lock_own_prescription(p_clinic_id, p_prescription_id);
  if v_row.status <> 'draft' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  -- The same save again, because its answer never arrived, changes nothing.
  if v_row.revision is distinct from p_revision + 1 or v_row.advice <> coalesce(btrim(p_advice), '')
    or private.prescription_items_json(p_clinic_id, v_row.id) <> private.items_as_json(p_items)
  then
    if v_row.revision is distinct from p_revision then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;
    perform private.write_items(v_row, p_items);
    update public.prescriptions set advice = coalesce(btrim(p_advice), ''), revision = revision + 1 where id = v_row.id;
  end if;
  return jsonb_build_object('revision', p_revision + 1, 'warnings', private.allergy_matches(p_clinic_id, v_row.id));
end $$;

create function public.sign_prescription(p_clinic_id uuid, p_prescription_id uuid, p_revision integer, p_allergy_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.prescriptions; v_doctor public.doctor_profiles; v_warnings jsonb; v_reason text := nullif(btrim(p_allergy_reason), '');
begin
  perform private.require_permission(p_clinic_id, 'prescriptions.sign');
  v_row := private.lock_own_prescription(p_clinic_id, p_prescription_id);
  if v_row.status <> 'draft' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  if v_row.revision is distinct from p_revision then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.prescription_items where clinic_id = p_clinic_id and prescription_id = v_row.id)
    or exists (select 1 from public.prescription_items where clinic_id = p_clinic_id and prescription_id = v_row.id and (dose = '' or frequency = ''))
  then raise exception 'PRESCRIPTION_INCOMPLETE' using errcode = 'P0001'; end if;
  select * into v_doctor from public.doctor_profiles where clinic_id = p_clinic_id and user_id = v_row.doctor_id;
  if v_doctor.registration_number is null then raise exception 'REGISTRATION_REQUIRED' using errcode = 'P0001'; end if;
  -- Checked again here: an allergy may have been recorded since the last save.
  v_warnings := private.allergy_matches(p_clinic_id, v_row.id);
  if v_warnings <> '[]'::jsonb and coalesce(char_length(v_reason), 0) < 5 then
    raise exception 'ALLERGY_REASON_REQUIRED' using errcode = 'P0001';
  end if;
  if char_length(v_reason) > 500 then raise exception 'invalid reason' using errcode = '22023'; end if;

  update public.prescriptions set status = 'signed', signed_at = now(),
    number = private.next_number(p_clinic_id, 'prescription', 'RX-'),
    issued = (
      select jsonb_build_object(
        'doctor', jsonb_build_object('name', private.person_name(v_row.doctor_id), 'qualifications', coalesce(v_doctor.qualifications, ''),
          'registration_number', v_doctor.registration_number,
          'specialty', coalesce((select s.name from public.medical_specialties s where s.id = v_doctor.specialty_id), '')),
        'clinic', jsonb_build_object('name', c.name, 'phone', coalesce(c.phone, ''), 'address', concat_ws(', ', nullif(btrim(c.address), ''), nullif(btrim(c.city), ''))),
        'patient', jsonb_build_object('name', p.full_name, 'number', p.patient_number, 'gender', p.gender,
          'date_of_birth', p.date_of_birth, 'dob_is_estimated', p.dob_is_estimated),
        'warnings', v_warnings,
        'allergy_reason', case when v_warnings = '[]'::jsonb then '' else v_reason end)
      from public.clinics c join public.patients p on p.clinic_id = c.id and p.id = v_row.patient_id where c.id = p_clinic_id)
  where id = v_row.id;
  perform private.write_audit(p_clinic_id, 'prescription.signed', 'prescriptions', v_row.id);
end $$;

-- With p_replace, returns a new draft holding the same medicines.
create function public.void_prescription(p_clinic_id uuid, p_prescription_id uuid, p_reason text, p_replace boolean)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_row public.prescriptions; v_new public.prescriptions;
begin
  perform private.require_permission(p_clinic_id, 'prescriptions.sign');
  v_row := private.lock_own_prescription(p_clinic_id, p_prescription_id);
  if v_row.status <> 'signed' then raise exception 'NOT_SIGNED' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
  update public.prescriptions set status = 'voided', voided_at = now(), void_reason = btrim(p_reason) where id = v_row.id;
  perform private.write_audit(p_clinic_id, 'prescription.voided', 'prescriptions', v_row.id);
  if not p_replace then return null; end if;
  begin
    insert into public.prescriptions (clinic_id, patient_id, consultation_id, doctor_id, advice, replaces_id)
    values (p_clinic_id, v_row.patient_id, v_row.consultation_id, v_row.doctor_id, v_row.advice, v_row.id) returning * into v_new;
  exception when unique_violation then
    raise exception 'DRAFT_EXISTS' using errcode = 'P0001';
  end;
  perform private.write_items(v_new, private.prescription_items_json(p_clinic_id, v_row.id));
  return v_new.id;
end $$;

create function public.discard_prescription(p_clinic_id uuid, p_prescription_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.prescriptions;
begin
  perform private.require_permission(p_clinic_id, 'prescriptions.create');
  v_row := private.lock_own_prescription(p_clinic_id, p_prescription_id);
  if v_row.status <> 'draft' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  update public.prescriptions set status = 'discarded' where id = v_row.id;
end $$;

create function public.save_prescription_set(p_clinic_id uuid, p_name text, p_items jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_items jsonb := private.items_as_json(p_items);
begin
  perform private.require_permission(p_clinic_id, 'prescriptions.create');
  if v_items = '[]'::jsonb then raise exception 'PRESCRIPTION_INCOMPLETE' using errcode = 'P0001'; end if;
  insert into public.prescription_templates (clinic_id, name, items) values (p_clinic_id, btrim(p_name), v_items);
exception when unique_violation then
  raise exception 'NAME_TAKEN' using errcode = 'P0001';
end $$;

-- For a consultation started by mistake. It stays in the record, marked as cancelled.
create function public.cancel_consultation(p_clinic_id uuid, p_consultation_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations;
begin
  perform private.require_permission(p_clinic_id, 'consultations.create');
  v_row := private.lock_own_consultation(p_clinic_id, p_consultation_id);
  if v_row.status <> 'open' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
  if exists (select 1 from public.prescriptions where clinic_id = p_clinic_id and consultation_id = v_row.id and status = 'signed') then
    raise exception 'HAS_PRESCRIPTION' using errcode = 'P0001';
  end if;
  update public.prescriptions set status = 'discarded' where clinic_id = p_clinic_id and consultation_id = v_row.id and status = 'draft';
  update public.consultations set status = 'cancelled', cancelled_reason = btrim(p_reason) where id = v_row.id;
  perform private.write_audit(p_clinic_id, 'consultation.cancelled', 'consultations', v_row.id);
end $$;

-- ---------------------------------------------------------------------------
-- Reading. Each call records the view before returning anything.
-- ---------------------------------------------------------------------------
create function public.open_consultation(p_clinic_id uuid, p_consultation_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations; v_revision integer;
begin
  perform private.require_permission(p_clinic_id, 'consultations.read');
  select * into v_row from public.consultations where clinic_id = p_clinic_id and id = p_consultation_id;
  if not found then return null; end if;
  perform private.record_view(p_clinic_id, v_row.patient_id, 'consultation', v_row.id);
  select revision into v_revision from public.clinical_notes where clinic_id = p_clinic_id and consultation_id = v_row.id;
  return jsonb_build_object(
    'id', v_row.id, 'patient_id', v_row.patient_id, 'doctor_id', v_row.doctor_id, 'appointment_id', v_row.appointment_id,
    'status', v_row.status, 'started_at', v_row.started_at, 'completed_at', v_row.completed_at, 'cancelled_reason', v_row.cancelled_reason,
    'revision', v_revision,
    'draft', private.note_content(p_clinic_id, v_row.id),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', v.version, 'content', v.content, 'reason', v.reason,
        'author_name', v.author_name, 'created_at', v.created_at) order by v.version desc)
      from public.clinical_note_versions v where v.clinic_id = p_clinic_id and v.consultation_id = v_row.id), '[]'::jsonb),
    'prescriptions', case when private.has_permission(p_clinic_id, 'prescriptions.read') then
      private.prescription_summaries(p_clinic_id, v_row.id) else '[]'::jsonb end);
end $$;

create function private.prescription_summaries(p_clinic_id uuid, p_consultation_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'status', p.status, 'number', p.number, 'signed_at', p.signed_at,
    'medicines', (select coalesce(jsonb_agg(btrim(i.medicine || ' ' || i.strength) order by i.sort_order), '[]'::jsonb)
      from public.prescription_items i where i.clinic_id = p.clinic_id and i.prescription_id = p.id)) order by p.created_at desc), '[]'::jsonb)
  from public.prescriptions p
  where p.clinic_id = p_clinic_id and p.consultation_id = p_consultation_id and p.status <> 'discarded';
$$;

-- The patient's visits, newest first, each summarised from the latest version of its note.
create function public.list_patient_visits(p_clinic_id uuid, p_patient_id uuid, p_limit integer, p_offset integer, p_except uuid)
returns table (id uuid, doctor_id uuid, status text, started_at timestamptz, version integer, chief_complaint text,
  diagnoses jsonb, prescriptions jsonb, total bigint)
language plpgsql security definer set search_path = ''
as $$
declare v_sees_prescriptions boolean := private.has_permission(p_clinic_id, 'prescriptions.read');
begin
  perform private.require_permission(p_clinic_id, 'consultations.read');
  if not exists (select 1 from public.patients p where p.clinic_id = p_clinic_id and p.id = p_patient_id) then
    raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform private.record_view(p_clinic_id, p_patient_id, 'medical_history', null);
  return query
  with page as (
    select c.*, count(*) over () as all_rows from public.consultations c
    where c.clinic_id = p_clinic_id and c.patient_id = p_patient_id and c.status <> 'cancelled' and c.id is distinct from p_except
    order by c.started_at desc, c.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select c.id, c.doctor_id, c.status, c.started_at, v.version, x.content -> 'note' ->> 'chief_complaint', x.content -> 'diagnoses',
    case when v_sees_prescriptions then private.prescription_summaries(p_clinic_id, c.id) else '[]'::jsonb end, c.all_rows
  from page c
  left join lateral (
    select n.version, n.content from public.clinical_note_versions n
    where n.clinic_id = p_clinic_id and n.consultation_id = c.id order by n.version desc limit 1
  ) v on true
  cross join lateral (select coalesce(v.content, private.note_content(p_clinic_id, c.id)) as content) x
  order by c.started_at desc, c.id;
end $$;

create function public.open_prescription(p_clinic_id uuid, p_prescription_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_row public.prescriptions;
begin
  perform private.require_permission(p_clinic_id, 'prescriptions.read');
  select * into v_row from public.prescriptions where clinic_id = p_clinic_id and id = p_prescription_id and status <> 'discarded';
  if not found then return null; end if;
  perform private.record_view(p_clinic_id, v_row.patient_id, 'prescription', v_row.id);
  return jsonb_build_object(
    'id', v_row.id, 'patient_id', v_row.patient_id, 'consultation_id', v_row.consultation_id, 'doctor_id', v_row.doctor_id,
    'status', v_row.status, 'number', v_row.number, 'advice', v_row.advice, 'revision', v_row.revision, 'issued', v_row.issued,
    'signed_at', v_row.signed_at, 'voided_at', v_row.voided_at, 'void_reason', v_row.void_reason,
    'items', private.prescription_items_json(p_clinic_id, v_row.id),
    'warnings', case when v_row.status = 'draft' then private.allergy_matches(p_clinic_id, v_row.id) else '[]'::jsonb end,
    'replaces', (select jsonb_build_object('id', r.id, 'number', r.number) from public.prescriptions r
      where r.clinic_id = p_clinic_id and r.id = v_row.replaces_id),
    'replaced_by', (select jsonb_build_object('id', r.id, 'number', r.number) from public.prescriptions r
      where r.clinic_id = p_clinic_id and r.replaces_id = v_row.id and r.status <> 'discarded' order by r.created_at desc limit 1));
end $$;

revoke execute on function
  private.freeze_prescription(), private.freeze_prescription_items(), private.checked_items(jsonb), private.items_as_json(jsonb),
  private.prescription_items_json(uuid, uuid), private.medicine_words(text), private.allergy_matches(uuid, uuid),
  private.lock_own_prescription(uuid, uuid), private.write_items(public.prescriptions, jsonb), private.prescription_summaries(uuid, uuid),
  public.create_prescription(uuid, uuid), public.save_prescription_draft(uuid, uuid, integer, text, jsonb),
  public.sign_prescription(uuid, uuid, integer, text), public.void_prescription(uuid, uuid, text, boolean),
  public.discard_prescription(uuid, uuid), public.save_prescription_set(uuid, text, jsonb), public.cancel_consultation(uuid, uuid, text),
  public.open_consultation(uuid, uuid), public.list_patient_visits(uuid, uuid, integer, integer, uuid), public.open_prescription(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.create_prescription(uuid, uuid), public.save_prescription_draft(uuid, uuid, integer, text, jsonb),
  public.sign_prescription(uuid, uuid, integer, text), public.void_prescription(uuid, uuid, text, boolean),
  public.discard_prescription(uuid, uuid), public.save_prescription_set(uuid, text, jsonb), public.cancel_consultation(uuid, uuid, text),
  public.open_consultation(uuid, uuid), public.list_patient_visits(uuid, uuid, integer, integer, uuid), public.open_prescription(uuid, uuid)
to authenticated;
