-- Phase 7, part 1: note templates for each specialty, and procedures.
--
-- A template adds questions to the ordinary note. MediDesk supplies starters.
-- They were not written or checked by a doctor, so a clinic cannot use one
-- directly: someone there reviews it, changes it and saves it as their own.

alter table public.clinical_templates
  -- Null for the general note.
  add column specialty_id uuid references public.medical_specialties (id) on delete restrict,
  add column archived_at timestamptz,
  add column created_by uuid default auth.uid();
create index clinical_templates_specialty_idx on public.clinical_templates (specialty_id);

-- Versions stay as they were used. Only archiving may change.
create function private.protect_template()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or (to_jsonb(new) - 'archived_at') is distinct from (to_jsonb(old) - 'archived_at') then
    raise exception 'templates cannot be changed, only replaced by a new version' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger append_only on public.clinical_templates;
create trigger protect_template before update or delete on public.clinical_templates
  for each row execute function private.protect_template();

insert into public.clinical_templates (template_key, version, name, specialty_id, schema)
select 'starter_' || s.code, 1, s.name, m.id, jsonb_build_object('questions', (
  select jsonb_agg(jsonb_build_object('id', 'q' || l.n, 'type', split_part(l.line, '|', 1), 'label', split_part(l.line, '|', 2), 'required', false,
    'options', case when split_part(l.line, '|', 1) = 'choice' then to_jsonb(string_to_array(split_part(l.line, '|', 3), ';')) else '[]'::jsonb end) order by l.n)
  from string_to_table(replace(s.questions, chr(13), ''), chr(10)) with ordinality as l (line, n)))
from (values
  ('general_medicine', 'General check-up', 'yes_no|Fever
short|How long has the patient been unwell?
choice|Appetite|Normal;Reduced;Poor
choice|Sleep|Normal;Disturbed
choice|Smoking or tobacco|Never;Stopped;Current
long|Heart and chest examination
long|Abdominal examination
long|Tests requested'),
  ('dentistry', 'Dental examination', 'short|Tooth or teeth affected
choice|Pain|None;Mild;Moderate;Severe
yes_no|Sensitive to hot or cold
yes_no|Bleeding gums
yes_no|Swelling
long|Teeth and gums on examination
long|X-ray findings
yes_no|Numbing injection given
long|Work planned for next visits'),
  ('dermatology', 'Skin examination', 'short|Where on the body
short|How long it has been there
yes_no|Itching
yes_no|Spreading or changing
long|Appearance: colour, size, shape and edges
yes_no|Scalp or nails affected
short|Creams or medicines already tried
long|Sample or skin test taken'),
  ('gynecology', 'Gynecology visit', 'short|First day of last period
choice|Periods|Regular;Irregular;Stopped;Not started
choice|Could the patient be pregnant?|No;Possibly;Yes
short|Pregnancies and births so far
short|Contraception in use
yes_no|Unusual bleeding
yes_no|Unusual discharge
yes_no|Patient agreed to the examination
yes_no|Chaperone present
long|Examination findings
long|Ultrasound findings'),
  ('pediatrics', 'Child visit', 'short|Who came with the child
choice|Birth|Full term;Early;Not known
choice|Feeding|Breast milk;Formula;Mixed;Solid food
choice|Vaccines up to date|Yes;No;Not known
short|Vaccines due
short|Head size (cm)
choice|Development for age|As expected;Some concern;Not checked
yes_no|Drinking and passing urine normally
long|Examination findings
long|Advice given to the parent'),
  ('cardiology', 'Heart visit', 'yes_no|Chest pain
long|Describe the pain: where, when, what brings it on
yes_no|Breathless on effort
yes_no|Breathless lying flat
yes_no|Heart racing or skipping
yes_no|Fainting
yes_no|Swollen ankles
yes_no|Family history of early heart disease
choice|Smoking or tobacco|Never;Stopped;Current
long|Heart sounds and pulses
long|ECG findings
long|Echo findings'),
  ('ophthalmology', 'Eye examination', 'choice|Eye affected|Right;Left;Both
short|Sight, right eye
short|Sight, left eye
short|Sight with glasses, right eye
short|Sight with glasses, left eye
short|Eye pressure, right (mmHg)
short|Eye pressure, left (mmHg)
yes_no|Pain or redness
yes_no|Sudden change in sight
long|Front of the eye
long|Back of the eye
long|Glasses prescribed'),
  ('physiotherapy', 'Physiotherapy assessment', 'short|Area treated
short|Pain now, from 0 to 10
short|What makes it worse
short|What makes it better
long|Movement and strength
long|Walking and posture
short|Goal agreed with the patient
long|Treatment given today
long|Exercises for home
short|Session number'),
  ('orthopedics', 'Bone and joint examination', 'short|Bone or joint affected
choice|Side|Right;Left;Both;Not one side
yes_no|Injury
long|How it happened
choice|Pain|None;Mild;Moderate;Severe
yes_no|Swelling
long|Range of movement
long|Feeling and circulation beyond the injury
long|X-ray or scan findings
short|Cast, splint or support used'),
  ('psychiatry', 'Mental health visit', 'long|Mood and main worries, in the patient''s words
choice|Sleep|Normal;Too little;Too much
choice|Appetite|Normal;Reduced;Increased
choice|Thoughts of self-harm or suicide|None;Present, no plan;Present, with a plan;Not asked
long|Safety plan, if needed
yes_no|Hearing or seeing things others do not
short|Alcohol or drug use
long|Appearance, speech and behaviour
long|Thinking, memory and understanding
short|Support at home'),
  ('ent', 'Ear, nose and throat examination', 'choice|Main area|Ear;Nose;Throat;More than one
choice|Side|Right;Left;Both;Not one side
yes_no|Hearing loss
yes_no|Discharge from the ear
yes_no|Dizziness
yes_no|Blocked nose or nosebleeds
yes_no|Trouble swallowing or hoarse voice
long|Ear examination
long|Nose and throat examination
long|Hearing test or scope findings'),
  ('neurology', 'Neurology examination', 'yes_no|Headache
yes_no|Fits or loss of consciousness
yes_no|Weakness or numbness
short|Side and part of the body affected
short|When it started, and how suddenly
long|Alertness, speech and memory
long|Face, eyes and swallowing
long|Strength, feeling and reflexes
long|Balance and walking
long|Scan or nerve test findings')
) as s (code, name, questions) join public.medical_specialties m on m.code = s.code;

do $$ begin
  perform private.check_intake_questions(t.schema -> 'questions') from public.clinical_templates t where t.schema ? 'questions';
end $$;

-- ---------------------------------------------------------------------------
-- Answers and procedures belong to the note: signed, corrected and shared with it.
-- ---------------------------------------------------------------------------
alter table public.clinical_notes add column answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object');

create table public.clinical_procedures (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  consultation_id uuid not null,
  sort_order integer not null,
  name text not null check (char_length(btrim(name)) between 2 and 200),
  -- Tooth, side or part of the body.
  site text not null default '' check (char_length(site) <= 200),
  -- Empty when the doctor who signs did it.
  performed_by text not null default '' check (char_length(performed_by) <= 120),
  outcome text not null default '' check (char_length(outcome) <= 1000),
  created_at timestamptz not null default now(),
  unique (clinic_id, consultation_id, sort_order),
  foreign key (clinic_id, patient_id, consultation_id) references public.consultations (clinic_id, patient_id, id) on delete restrict
);
create index clinical_procedures_patient_idx on public.clinical_procedures (clinic_id, patient_id, consultation_id);
alter table public.clinical_procedures enable row level security;
revoke all on public.clinical_procedures from public, anon, authenticated;
create trigger no_truncate before truncate on public.clinical_procedures for each statement execute function private.reject_change();
create trigger freeze_signed before insert or update or delete on public.clinical_procedures
  for each row execute function private.freeze_note_details();

-- The template may change until the note is signed.
create or replace function private.freeze_finished_consultation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or old.status <> 'open' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  if (new.patient_id, new.doctor_id) is distinct from (old.patient_id, old.doctor_id) then
    raise exception 'consultation identity cannot change' using errcode = '23514';
  end if;
  return new;
end $$;

create function private.template_questions(p_template_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$ select coalesce(t.schema -> 'questions', '[]'::jsonb) from public.clinical_templates t where t.id = p_template_id; $$;

create function private.template_summary(p_template_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$ select jsonb_build_object('id', t.id, 'name', t.name, 'questions', coalesce(t.schema -> 'questions', '[]'::jsonb)) from public.clinical_templates t where t.id = p_template_id; $$;

-- Left out when empty, so notes signed before this existed still compare as equal.
create function private.optional_content(p_answers jsonb, p_procedures jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select case when p_answers = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('answers', p_answers) end
    || case when p_procedures = '[]'::jsonb then '{}'::jsonb else jsonb_build_object('procedures', p_procedures) end;
$$;

create or replace function private.note_content(p_clinic_id uuid, p_consultation_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'note', jsonb_build_object('chief_complaint', n.chief_complaint, 'subjective', n.subjective, 'objective', n.objective,
      'assessment', n.assessment, 'plan', n.plan, 'follow_up', n.follow_up),
    'vitals', coalesce((select jsonb_object_agg(v.type, trim_scale(v.value)) from public.vitals v
      where v.clinic_id = n.clinic_id and v.consultation_id = n.consultation_id), '{}'::jsonb),
    'diagnoses', coalesce((select jsonb_agg(jsonb_build_object('description', d.description, 'code', d.code, 'status', d.status) order by d.sort_order)
      from public.diagnoses d where d.clinic_id = n.clinic_id and d.consultation_id = n.consultation_id), '[]'::jsonb))
    || private.optional_content(n.answers, coalesce((
      select jsonb_agg(jsonb_build_object('name', p.name, 'site', p.site, 'performed_by', p.performed_by, 'outcome', p.outcome) order by p.sort_order)
      from public.clinical_procedures p where p.clinic_id = n.clinic_id and p.consultation_id = n.consultation_id), '[]'::jsonb))
  from public.clinical_notes n where n.clinic_id = p_clinic_id and n.consultation_id = p_consultation_id;
$$;

create or replace function private.note_is_empty(p_content jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select not exists (select 1 from jsonb_each_text(p_content -> 'note') f where btrim(f.value) <> '')
    and jsonb_array_length(p_content -> 'diagnoses') = 0 and not p_content ? 'answers' and not p_content ? 'procedures';
$$;

-- Puts what was typed into the stored shape, holding it to the same rules as the tables.
drop function private.checked_content(jsonb);
create function private.checked_content(p_content jsonb, p_questions jsonb)
returns jsonb language plpgsql immutable set search_path = ''
as $$
declare v_note jsonb; v_vitals jsonb; v_diagnoses jsonb; v_procedures jsonb; v_answers jsonb;
begin
  select jsonb_object_agg(f.name, coalesce(p_content -> 'note' ->> f.name, '')) into v_note
  from unnest(array['chief_complaint', 'subjective', 'objective', 'assessment', 'plan', 'follow_up']) as f (name);
  select coalesce(jsonb_object_agg(v.key, trim_scale(v.value::numeric(6, 2))), '{}'::jsonb) into v_vitals
  from jsonb_each_text(p_content -> 'vitals') v;
  select coalesce(jsonb_agg(jsonb_build_object('description', btrim(d.item ->> 'description'), 'code', coalesce(btrim(d.item ->> 'code'), ''),
    'status', d.item ->> 'status') order by d.n), '[]'::jsonb) into v_diagnoses
  from jsonb_array_elements(p_content -> 'diagnoses') with ordinality as d (item, n);
  select coalesce(jsonb_agg(jsonb_build_object('name', btrim(d.item ->> 'name'), 'site', coalesce(btrim(d.item ->> 'site'), ''),
    'performed_by', coalesce(btrim(d.item ->> 'performed_by'), ''), 'outcome', coalesce(btrim(d.item ->> 'outcome'), '')) order by d.n), '[]'::jsonb) into v_procedures
  from jsonb_array_elements(coalesce(p_content -> 'procedures', '[]'::jsonb)) with ordinality as d (item, n);
  v_answers := private.clean_intake_answers(p_questions, coalesce(p_content -> 'answers', '{}'::jsonb));
  if exists (select 1 from jsonb_each_text(v_note) f
      where char_length(f.value) > case when f.key in ('chief_complaint', 'follow_up') then 500 else 10000 end)
    or exists (select 1 from jsonb_each_text(v_vitals) v where v.value::numeric <= 0 or v.key not in
      ('systolic', 'diastolic', 'pulse', 'temperature', 'respiratory_rate', 'oxygen_saturation', 'weight', 'height', 'blood_glucose'))
    or jsonb_array_length(v_diagnoses) > 20
    or exists (select 1 from jsonb_array_elements(v_diagnoses) d where char_length(coalesce(d ->> 'description', '')) not between 2 and 300
      or char_length(d ->> 'code') > 20 or coalesce(d ->> 'status', '') not in ('provisional', 'confirmed', 'ruled_out'))
    or jsonb_array_length(v_procedures) > 20
    or exists (select 1 from jsonb_array_elements(v_procedures) d where char_length(coalesce(d ->> 'name', '')) not between 2 and 200
      or char_length(d ->> 'site') > 200 or char_length(d ->> 'performed_by') > 120 or char_length(d ->> 'outcome') > 1000)
  then raise exception 'invalid note' using errcode = '22023'; end if;
  return jsonb_build_object('note', v_note, 'vitals', v_vitals, 'diagnoses', v_diagnoses) || private.optional_content(v_answers, v_procedures);
end $$;

create or replace function private.write_note(p_consultation public.consultations, p_content jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_note jsonb := p_content -> 'note';
begin
  if jsonb_array_length(p_content -> 'diagnoses') > 20 then raise exception 'too many diagnoses' using errcode = '22023'; end if;
  update public.clinical_notes set
    chief_complaint = coalesce(v_note ->> 'chief_complaint', ''), subjective = coalesce(v_note ->> 'subjective', ''),
    objective = coalesce(v_note ->> 'objective', ''), assessment = coalesce(v_note ->> 'assessment', ''),
    plan = coalesce(v_note ->> 'plan', ''), follow_up = coalesce(v_note ->> 'follow_up', ''), revision = revision + 1,
    answers = coalesce(p_content -> 'answers', '{}'::jsonb)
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
  delete from public.clinical_procedures where clinic_id = p_consultation.clinic_id and consultation_id = p_consultation.id;
  insert into public.clinical_procedures (clinic_id, patient_id, consultation_id, sort_order, name, site, performed_by, outcome)
  select p_consultation.clinic_id, p_consultation.patient_id, p_consultation.id, d.n, d.item ->> 'name', d.item ->> 'site', d.item ->> 'performed_by', d.item ->> 'outcome'
  from jsonb_array_elements(coalesce(p_content -> 'procedures', '[]'::jsonb)) with ordinality as d (item, n);
end $$;

create or replace function public.save_consultation_draft(p_clinic_id uuid, p_consultation_id uuid, p_revision integer, p_content jsonb)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations; v_revision integer; v_content jsonb;
begin
  perform private.require_permission(p_clinic_id, 'consultations.create');
  v_row := private.lock_own_consultation(p_clinic_id, p_consultation_id);
  if v_row.status <> 'open' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  v_content := private.checked_content(p_content, private.template_questions(v_row.template_id));
  select revision into v_revision from public.clinical_notes where clinic_id = p_clinic_id and consultation_id = v_row.id;
  -- The same save again, because its answer never arrived.
  if v_revision = p_revision + 1 and private.note_content(p_clinic_id, v_row.id) = v_content then return v_revision; end if;
  if v_revision is distinct from p_revision then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;
  perform private.write_note(v_row, v_content);
  return v_revision + 1;
end $$;

create or replace function public.amend_clinical_note(p_clinic_id uuid, p_consultation_id uuid, p_version integer, p_content jsonb, p_reason text)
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
  v_content := private.checked_content(p_content, private.template_questions(v_row.template_id));
  if private.note_is_empty(v_content) then raise exception 'NOTE_EMPTY' using errcode = 'P0001'; end if;
  if v_content = v_latest.content then raise exception 'NOTHING_CHANGED' using errcode = 'P0001'; end if;
  insert into public.clinical_note_versions (clinic_id, consultation_id, version, content, reason, author_id, author_name)
  values (p_clinic_id, v_row.id, v_latest.version + 1, v_content, btrim(p_reason), v_row.doctor_id, private.person_name(v_row.doctor_id));
  perform private.write_audit(p_clinic_id, 'consultation.amended', 'consultations', v_row.id, jsonb_build_object('version', v_latest.version + 1));
end $$;

-- ---------------------------------------------------------------------------
-- Choosing a template
-- ---------------------------------------------------------------------------

-- What a doctor may write with: the general note, and the clinic's own templates in their newest version.
create function private.usable_templates(p_clinic_id uuid)
returns setof public.clinical_templates language sql stable security definer set search_path = ''
as $$
  select t.* from public.clinical_templates t
  where t.archived_at is null
    and ((t.clinic_id is null and t.specialty_id is null) or t.clinic_id = p_clinic_id)
    and not exists (select 1 from public.clinical_templates n
      where n.clinic_id is not distinct from t.clinic_id and n.template_key = t.template_key and n.version > t.version);
$$;

-- The one this doctor used last, or the general note.
create function private.default_template(p_clinic_id uuid, p_doctor_id uuid)
returns uuid language sql stable security definer set search_path = ''
as $$
  select u.id from private.usable_templates(p_clinic_id) u
  order by (u.clinic_id, u.template_key) is not distinct from (
      select row(t.clinic_id, t.template_key) from public.consultations c join public.clinical_templates t on t.id = c.template_id
      where c.clinic_id = p_clinic_id and c.doctor_id = p_doctor_id and c.status <> 'cancelled' order by c.started_at desc limit 1) desc,
    u.clinic_id is null desc
  limit 1;
$$;

create or replace function public.start_consultation(p_clinic_id uuid, p_patient_id uuid, p_appointment_id uuid)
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
  values (p_clinic_id, p_patient_id, v_doctor, v_appointment_id, private.default_template(p_clinic_id, v_doctor))
  returning id into v_id;
  insert into public.clinical_notes (clinic_id, consultation_id) values (p_clinic_id, v_id);
  perform private.write_audit(p_clinic_id, 'consultation.started', 'consultations', v_id);
  return v_id;
end $$;

-- Answers belong to the questions they were given to, so a new template starts without any.
create function public.set_consultation_template(p_clinic_id uuid, p_consultation_id uuid, p_revision integer, p_template_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.consultations;
begin
  perform private.require_permission(p_clinic_id, 'consultations.create');
  v_row := private.lock_own_consultation(p_clinic_id, p_consultation_id);
  if v_row.status <> 'open' then raise exception 'RECORD_SIGNED' using errcode = 'P0001'; end if;
  if v_row.template_id = p_template_id then return; end if;
  if not exists (select 1 from private.usable_templates(p_clinic_id) u where u.id = p_template_id) then
    raise exception 'TEMPLATE_NOT_FOUND' using errcode = 'P0001';
  end if;
  update public.clinical_notes set answers = '{}'::jsonb, revision = revision + 1
  where clinic_id = p_clinic_id and consultation_id = v_row.id and revision = p_revision;
  if not found then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;
  update public.consultations set template_id = p_template_id where id = v_row.id;
end $$;

-- ---------------------------------------------------------------------------
-- The library and the editor
-- ---------------------------------------------------------------------------
create function public.list_clinical_templates(p_clinic_id uuid)
returns table (id uuid, template_key text, version integer, name text, specialty_id uuid, specialty text, questions jsonb, source text, archived boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_permission(p_clinic_id, 'templates.manage') then perform private.require_permission(p_clinic_id, 'consultations.read'); end if;
  return query
  select t.id, t.template_key, t.version, t.name, t.specialty_id, m.name, coalesce(t.schema -> 'questions', '[]'::jsonb),
    case when t.clinic_id is not null then 'clinic' when t.specialty_id is null then 'general' else 'starter' end, t.archived_at is not null
  from public.clinical_templates t left join public.medical_specialties m on m.id = t.specialty_id
  where (t.clinic_id is null or t.clinic_id = p_clinic_id)
    and not exists (select 1 from public.clinical_templates n
      where n.clinic_id is not distinct from t.clinic_id and n.template_key = t.template_key and n.version > t.version)
  order by m.name nulls first, t.name, t.id;
end $$;

create function private.require_free_template_name(p_clinic_id uuid, p_key text, p_name text)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if exists (select 1 from private.usable_templates(p_clinic_id) u
    where u.template_key is distinct from p_key and lower(btrim(u.name)) = lower(btrim(p_name)))
  then raise exception 'NAME_TAKEN' using errcode = 'P0001'; end if;
end $$;

-- p_key null adds a template. Otherwise the change becomes its next version. Returns the key.
create function public.save_clinical_template(p_clinic_id uuid, p_key text, p_name text, p_specialty_id uuid, p_questions jsonb)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_key text := coalesce(p_key, 'clinic_' || replace(gen_random_uuid()::text, '-', '')); v_version integer; v_questions jsonb; v_id uuid;
begin
  perform private.require_permission(p_clinic_id, 'templates.manage');
  perform private.check_intake_questions(p_questions);
  -- A doctor must be able to save a half-written note, so nothing in it is compulsory.
  select jsonb_agg(q.item || '{"required": false}'::jsonb order by q.n) into v_questions from jsonb_array_elements(p_questions) with ordinality as q (item, n);
  if not exists (select 1 from public.medical_specialties m where m.id = p_specialty_id) then raise exception 'invalid specialty' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('templates' || p_clinic_id::text, 0));
  select max(t.version) into v_version from public.clinical_templates t where t.clinic_id = p_clinic_id and t.template_key = v_key;
  if p_key is not null and v_version is null then raise exception 'TEMPLATE_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.require_free_template_name(p_clinic_id, v_key, p_name);
  insert into public.clinical_templates (clinic_id, template_key, version, name, specialty_id, schema)
  values (p_clinic_id, v_key, coalesce(v_version, 0) + 1, btrim(p_name), p_specialty_id, jsonb_build_object('questions', v_questions)) returning id into v_id;
  perform private.write_audit(p_clinic_id, 'clinical_template.saved', 'clinical_templates', v_id, jsonb_build_object('version', coalesce(v_version, 0) + 1));
  return v_key;
end $$;

create function public.set_clinical_template_archived(p_clinic_id uuid, p_key text, p_archived boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.clinical_templates;
begin
  perform private.require_permission(p_clinic_id, 'templates.manage');
  perform pg_advisory_xact_lock(hashtextextended('templates' || p_clinic_id::text, 0));
  select * into v_row from public.clinical_templates t where t.clinic_id = p_clinic_id and t.template_key = p_key order by t.version desc limit 1;
  if not found then raise exception 'TEMPLATE_NOT_FOUND' using errcode = 'P0001'; end if;
  if not p_archived then perform private.require_free_template_name(p_clinic_id, p_key, v_row.name); end if;
  update public.clinical_templates set archived_at = case when p_archived then now() end where id = v_row.id;
  perform private.write_audit(p_clinic_id, 'clinical_template.saved', 'clinical_templates', v_row.id, jsonb_build_object('archived', p_archived));
end $$;

-- ---------------------------------------------------------------------------
-- Reading, now with the template a note was written with
-- ---------------------------------------------------------------------------
create or replace function public.open_consultation(p_clinic_id uuid, p_consultation_id uuid)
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
    'revision', v_revision, 'template', private.template_summary(v_row.template_id),
    'draft', private.note_content(p_clinic_id, v_row.id),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', v.version, 'content', v.content, 'reason', v.reason,
        'author_name', v.author_name, 'created_at', v.created_at) order by v.version desc)
      from public.clinical_note_versions v where v.clinic_id = p_clinic_id and v.consultation_id = v_row.id), '[]'::jsonb),
    'prescriptions', case when private.has_permission(p_clinic_id, 'prescriptions.read') then
      private.prescription_summaries(p_clinic_id, v_row.id) else '[]'::jsonb end);
end $$;

create or replace function public.open_my_consultation(p_account_id uuid, p_consultation_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  if not private.is_shared(v_account, 'consultation', p_consultation_id) then return null; end if;
  perform private.record_portal_view(v_account, 'consultation', p_consultation_id);
  return (
    select jsonb_build_object('id', c.id, 'started_at', c.started_at, 'doctor_name', v.author_name, 'version', v.version,
      'signed_at', v.created_at, 'content', v.content, 'template', private.template_summary(c.template_id))
    from public.consultations c join public.clinical_note_versions v on v.clinic_id = c.clinic_id and v.consultation_id = c.id
    where c.clinic_id = v_account.clinic_id and c.id = p_consultation_id order by v.version desc limit 1);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('protect_template', 'template_questions', 'template_summary', 'optional_content', 'checked_content',
        'usable_templates', 'default_template', 'require_free_template_name'))
      or (n.nspname = 'public' and p.proname in ('set_consultation_template', 'list_clinical_templates', 'save_clinical_template', 'set_clinical_template_archived'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
