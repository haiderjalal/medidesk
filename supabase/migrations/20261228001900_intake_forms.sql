-- Phase 6, part 4: intake forms.
--
-- Staff send a form to a patient, who answers it in the portal. Answers are
-- what the patient said. Nothing is copied into the medical record: a clinician
-- reads them and decides.

create table public.intake_forms (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  active boolean not null default true,
  current_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, id)
);
create unique index intake_forms_name_idx on public.intake_forms (clinic_id, lower(btrim(name))) where active;

-- A changed form is a new version, so old answers keep the questions they were given to.
create table public.intake_form_versions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  form_id uuid not null,
  version integer not null check (version > 0),
  name text not null,
  questions jsonb not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (clinic_id, id),
  unique (clinic_id, form_id, version),
  foreign key (clinic_id, form_id) references public.intake_forms (clinic_id, id) on delete restrict
);

create table public.intake_responses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  form_version_id uuid not null,
  status text not null default 'sent' check (status in ('sent', 'submitted', 'reviewed', 'withdrawn')),
  answers jsonb,
  sent_by uuid not null default auth.uid(),
  submitted_by uuid,
  submitted_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status in ('submitted', 'reviewed')) = (answers is not null)),
  check ((answers is null) = (submitted_at is null)),
  check ((status = 'reviewed') = (reviewed_at is not null)),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict,
  foreign key (clinic_id, form_version_id) references public.intake_form_versions (clinic_id, id) on delete restrict
);
create index intake_responses_patient_idx on public.intake_responses (clinic_id, patient_id, created_at desc);
create index intake_responses_version_idx on public.intake_responses (clinic_id, form_version_id);

do $$
declare t text;
begin
  foreach t in array array['intake_forms', 'intake_form_versions', 'intake_responses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('create trigger prevent_clinic_change before update on public.%I for each row execute function private.prevent_clinic_change()', t);
  end loop;
  -- Questions hold nothing about a patient. Answers are reached through functions that record who looked.
  foreach t in array array['intake_forms', 'intake_form_versions'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated
      using (clinic_id in (select private.clinics_with_permission(''patients.read'')))', t || '_select', t);
  end loop;
end $$;
create trigger set_updated_at before update on public.intake_forms for each row execute function private.set_updated_at();
create trigger append_only before update or delete on public.intake_form_versions for each row execute function private.reject_change();

create function private.protect_intake_answers()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.answers is not null and (new.answers, new.form_version_id, new.patient_id, new.submitted_by, new.submitted_at)
      is distinct from (old.answers, old.form_version_id, old.patient_id, old.submitted_by, old.submitted_at) then
    raise exception 'submitted answers cannot be changed' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger protect_intake_answers before update on public.intake_responses for each row execute function private.protect_intake_answers();

alter table public.data_access_logs drop constraint data_access_logs_resource_type_check;
alter table public.data_access_logs add constraint data_access_logs_resource_type_check
  check (resource_type in ('medical_history', 'identifier', 'document', 'consultation', 'prescription', 'intake_form'));

-- ---------------------------------------------------------------------------
-- Shapes
-- ---------------------------------------------------------------------------
-- [{ id, label, type: short|long|yes_no|choice, required, options }]
create function private.check_intake_questions(p_questions jsonb)
returns void language plpgsql immutable set search_path = ''
as $$
declare q jsonb;
begin
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 40 then
    raise exception 'invalid questions' using errcode = '22023';
  end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    if not coalesce(q ->> 'id' ~ '^[a-z0-9-]{1,40}$' and char_length(btrim(q ->> 'label')) between 2 and 300
        and q ->> 'type' in ('short', 'long', 'yes_no', 'choice') and jsonb_typeof(q -> 'required') = 'boolean'
        and jsonb_typeof(q -> 'options') = 'array', false) then
      raise exception 'invalid question' using errcode = '22023';
    end if;
    if q ->> 'type' = 'choice' and (jsonb_array_length(q -> 'options') not between 2 and 20 or exists (
      select 1 from jsonb_array_elements(q -> 'options') o where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 120
    )) then raise exception 'invalid options' using errcode = '22023'; end if;
  end loop;
  if (select count(distinct value ->> 'id') from jsonb_array_elements(p_questions)) <> jsonb_array_length(p_questions) then
    raise exception 'repeated question' using errcode = '22023';
  end if;
end $$;

-- Keeps only answers to questions that were asked, and refuses anything that does not fit them.
create function private.clean_intake_answers(p_questions jsonb, p_answers jsonb)
returns jsonb language plpgsql immutable set search_path = ''
as $$
declare q jsonb; v_text text; v_result jsonb := '{}'::jsonb;
begin
  if jsonb_typeof(p_answers) is distinct from 'object' then raise exception 'INTAKE_INCOMPLETE' using errcode = 'P0001'; end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    v_text := nullif(btrim(p_answers ->> (q ->> 'id')), '');
    if v_text is null then
      if (q ->> 'required')::boolean then raise exception 'INTAKE_INCOMPLETE' using errcode = 'P0001'; end if;
      continue;
    end if;
    if not (case q ->> 'type'
      when 'short' then char_length(v_text) <= 200
      when 'long' then char_length(v_text) <= 2000
      when 'yes_no' then v_text in ('yes', 'no')
      else (q -> 'options') ? v_text end) then
      raise exception 'INTAKE_INCOMPLETE' using errcode = 'P0001';
    end if;
    v_result := v_result || jsonb_build_object(q ->> 'id', v_text);
  end loop;
  return v_result;
end $$;

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------
create function public.save_intake_form(p_clinic_id uuid, p_form_id uuid, p_name text, p_questions jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_form public.intake_forms;
begin
  perform private.require_permission(p_clinic_id, 'templates.manage');
  perform private.check_intake_questions(p_questions);
  begin
    if p_form_id is null then
      insert into public.intake_forms (clinic_id, name) values (p_clinic_id, btrim(p_name)) returning * into v_form;
    else
      update public.intake_forms set name = btrim(p_name), current_version = current_version + 1
      where clinic_id = p_clinic_id and id = p_form_id returning * into v_form;
      if not found then raise exception 'INTAKE_FORM_NOT_FOUND' using errcode = 'P0001'; end if;
    end if;
  exception when unique_violation then
    raise exception 'NAME_TAKEN' using errcode = 'P0001';
  end;
  insert into public.intake_form_versions (clinic_id, form_id, version, name, questions)
  values (p_clinic_id, v_form.id, v_form.current_version, v_form.name, p_questions);
  perform private.write_audit(p_clinic_id, 'intake_form.saved', 'intake_forms', v_form.id, jsonb_build_object('version', v_form.current_version));
  return v_form.id;
end $$;

create function public.set_intake_form_active(p_clinic_id uuid, p_form_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'templates.manage');
  begin
    update public.intake_forms set active = p_active where clinic_id = p_clinic_id and id = p_form_id;
  exception when unique_violation then raise exception 'NAME_TAKEN' using errcode = 'P0001'; end;
  if not found then raise exception 'INTAKE_FORM_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.write_audit(p_clinic_id, 'intake_form.saved', 'intake_forms', p_form_id, jsonb_build_object('active', p_active));
end $$;

create function public.send_intake_form(p_clinic_id uuid, p_patient_id uuid, p_form_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_version uuid; v_id uuid; v_status text;
begin
  perform private.require_permission(p_clinic_id, 'patients.update');
  -- Locked, so that two people cannot send the same form at once.
  select status into v_status from public.patients where clinic_id = p_clinic_id and id = p_patient_id for update;
  if not found then raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_status <> 'active' then raise exception 'PATIENT_NOT_ACTIVE' using errcode = 'P0001'; end if;
  select v.id into v_version from public.intake_forms f
  join public.intake_form_versions v on v.clinic_id = f.clinic_id and v.form_id = f.id and v.version = f.current_version
  where f.clinic_id = p_clinic_id and f.id = p_form_id and f.active;
  if not found then raise exception 'INTAKE_FORM_NOT_FOUND' using errcode = 'P0001'; end if;
  if exists (
    select 1 from public.intake_responses r join public.intake_form_versions v on v.clinic_id = r.clinic_id and v.id = r.form_version_id
    where r.clinic_id = p_clinic_id and r.patient_id = p_patient_id and r.status = 'sent' and v.form_id = p_form_id
  ) then raise exception 'INTAKE_ALREADY_SENT' using errcode = 'P0001'; end if;
  insert into public.intake_responses (clinic_id, patient_id, form_version_id) values (p_clinic_id, p_patient_id, v_version) returning id into v_id;
  perform private.write_audit(p_clinic_id, 'intake_form.sent', 'patients', p_patient_id);
  return v_id;
end $$;

create function public.withdraw_intake_form(p_clinic_id uuid, p_response_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'patients.update');
  update public.intake_responses set status = 'withdrawn' where clinic_id = p_clinic_id and id = p_response_id and status = 'sent';
  if not found then raise exception 'INTAKE_NOT_OPEN' using errcode = 'P0001'; end if;
end $$;

-- Which forms and how far along, without any answer.
create function public.list_intake_responses(p_clinic_id uuid, p_patient_id uuid)
returns table (id uuid, name text, status text, created_at timestamptz, submitted_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'patients.read');
  return query select r.id, v.name, r.status, r.created_at, r.submitted_at
  from public.intake_responses r join public.intake_form_versions v on v.clinic_id = r.clinic_id and v.id = r.form_version_id
  where r.clinic_id = p_clinic_id and r.patient_id = p_patient_id and r.status <> 'withdrawn'
  order by r.created_at desc, r.id limit 200;
end $$;

create function public.open_intake_response(p_clinic_id uuid, p_response_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_row public.intake_responses;
begin
  perform private.require_permission(p_clinic_id, 'consultations.read');
  select * into v_row from public.intake_responses where clinic_id = p_clinic_id and id = p_response_id and answers is not null;
  if not found then return null; end if;
  perform private.record_view(p_clinic_id, v_row.patient_id, 'intake_form', v_row.id);
  return (
    select jsonb_build_object('id', v_row.id, 'patient_id', v_row.patient_id, 'name', v.name, 'questions', v.questions, 'answers', v_row.answers,
      'status', v_row.status, 'submitted_at', v_row.submitted_at, 'submitted_by', private.person_name(v_row.submitted_by),
      'reviewed_at', v_row.reviewed_at, 'reviewed_by', case when v_row.reviewed_by is not null then private.person_name(v_row.reviewed_by) end)
    from public.intake_form_versions v where v.clinic_id = v_row.clinic_id and v.id = v_row.form_version_id);
end $$;

create function public.review_intake_response(p_clinic_id uuid, p_response_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'consultations.create');
  update public.intake_responses set status = 'reviewed', reviewed_at = now(), reviewed_by = (select private.current_user_id())
  where clinic_id = p_clinic_id and id = p_response_id and status = 'submitted';
  if not found then raise exception 'INTAKE_NOT_OPEN' using errcode = 'P0001'; end if;
  perform private.write_audit(p_clinic_id, 'intake_form.reviewed', 'intake_responses', p_response_id);
end $$;

-- ---------------------------------------------------------------------------
-- Patients
-- ---------------------------------------------------------------------------
create function public.list_my_intake_forms(p_account_id uuid)
returns table (id uuid, name text, is_open boolean, created_at timestamptz, submitted_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  return query select r.id, v.name, r.status = 'sent', r.created_at, r.submitted_at
  from public.intake_responses r join public.intake_form_versions v on v.clinic_id = r.clinic_id and v.id = r.form_version_id
  where r.clinic_id = v_account.clinic_id and r.patient_id = v_account.patient_id and r.status <> 'withdrawn'
  order by r.status <> 'sent', r.created_at desc, r.id limit 200;
end $$;

create function public.open_my_intake_form(p_account_id uuid, p_response_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id); v_row public.intake_responses;
begin
  select * into v_row from public.intake_responses
  where clinic_id = v_account.clinic_id and patient_id = v_account.patient_id and id = p_response_id and status <> 'withdrawn';
  if not found then return null; end if;
  if v_row.answers is not null then perform private.record_portal_view(v_account, 'intake_form', v_row.id); end if;
  return (
    select jsonb_build_object('id', v_row.id, 'name', v.name, 'questions', v.questions, 'answers', v_row.answers, 'submitted_at', v_row.submitted_at)
    from public.intake_form_versions v where v.clinic_id = v_row.clinic_id and v.id = v_row.form_version_id);
end $$;

create function public.submit_my_intake_form(p_account_id uuid, p_response_id uuid, p_answers jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id); v_row public.intake_responses; v_questions jsonb;
begin
  if not private.clinic_is_writable(v_account.clinic_id) then raise exception 'INTAKE_CLOSED' using errcode = 'P0001'; end if;
  select * into v_row from public.intake_responses
  where clinic_id = v_account.clinic_id and patient_id = v_account.patient_id and id = p_response_id for update;
  if not found or v_row.status <> 'sent' then raise exception 'INTAKE_NOT_OPEN' using errcode = 'P0001'; end if;
  select v.questions into v_questions from public.intake_form_versions v where v.clinic_id = v_row.clinic_id and v.id = v_row.form_version_id;
  update public.intake_responses set status = 'submitted', answers = private.clean_intake_answers(v_questions, p_answers),
    submitted_at = now(), submitted_by = v_account.user_id
  where id = v_row.id;
  perform private.write_audit(v_account.clinic_id, 'intake_form.submitted', 'patients', v_account.patient_id);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('protect_intake_answers', 'check_intake_questions', 'clean_intake_answers'))
      or (n.nspname = 'public' and p.proname in ('save_intake_form', 'set_intake_form_active', 'send_intake_form', 'withdraw_intake_form', 'list_intake_responses',
        'open_intake_response', 'review_intake_response', 'list_my_intake_forms', 'open_my_intake_form', 'submit_my_intake_form'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
