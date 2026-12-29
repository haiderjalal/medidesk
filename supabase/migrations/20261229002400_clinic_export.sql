-- A clinic's own copy of its records.
--
-- Only the owner may take one, also after the subscription has ended. The server
-- checks the password again and then opens an export for ten minutes; the owner's
-- session alone cannot open one. Every file taken is in the audit log.

create table public.clinic_exports (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete restrict,
  requested_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  check (expires_at <= created_at + interval '1 hour')
);
create index clinic_exports_clinic_idx on public.clinic_exports (clinic_id, created_at desc);
create index clinic_exports_requested_by_idx on public.clinic_exports (requested_by);
alter table public.clinic_exports enable row level security;
revoke all on public.clinic_exports from anon, authenticated;

-- For the server only, after it has checked the password.
create function public.start_clinic_export(p_clinic_id uuid, p_user_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if not exists (
    select 1 from public.clinic_members m join public.roles r on r.id = m.role_id
    where m.clinic_id = p_clinic_id and m.user_id = p_user_id and m.status = 'active' and r.is_system_role and r.key = 'clinic_owner') then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  insert into public.clinic_exports (clinic_id, requested_by) values (p_clinic_id, p_user_id) returning id into v_id;
  insert into public.audit_logs (clinic_id, actor_id, action, resource_type, resource_id)
  values (p_clinic_id, p_user_id, 'clinic.export_started', 'clinic_exports', v_id);
  return v_id;
end $$;

-- "Question: answer", in the order the questions were asked.
create function private.describe_answers(p_questions jsonb, p_answers jsonb)
returns text language sql immutable set search_path = ''
as $$
  select string_agg((q.value ->> 'label') || ': ' || (p_answers ->> (q.value ->> 'id')), E'\n' order by q.ordinality)
  from jsonb_array_elements(coalesce(p_questions, '[]'::jsonb)) with ordinality q
  where p_answers ->> (q.value ->> 'id') is not null;
$$;

create function private.export_money(p_minor bigint)
returns text language sql immutable set search_path = ''
as $$ select to_char(p_minor / 100.0, 'FM999999999999990.00'); $$;

create function private.export_time(p_at timestamptz, p_zone text)
returns text language sql stable set search_path = ''
as $$ select to_char(p_at at time zone p_zone, 'YYYY-MM-DD HH24:MI'); $$;

-- One page of one file. The cells are in the order of the headings in exportFiles.ts.
create function private.export_page(p_clinic_id uuid, p_kind text, p_zone text, p_after_at timestamptz, p_after_id uuid, p_limit integer)
returns table (at timestamptz, id uuid, cells jsonb) language plpgsql stable security definer set search_path = ''
as $$
begin
  case p_kind
  when 'patients' then return query
    select x.created_at, x.id, jsonb_build_array(x.patient_number, x.full_name, x.gender, x.date_of_birth, x.dob_is_estimated, x.phone_e164, x.email, x.address, x.city, x.status,
      (select string_agg(i.type || ': ' || i.value, E'\n' order by i.created_at) from public.patient_identifiers i where i.clinic_id = x.clinic_id and i.patient_id = x.id and i.active),
      private.export_time(x.created_at, p_zone))
    from public.patients x where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'contacts' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, x.name, x.relationship, x.phone_e164, x.is_emergency, x.is_guardian, x.active)
    from public.patient_contacts x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'consents' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, x.type, x.version, x.given, x.method, private.person_name(x.recorded_by), private.export_time(x.created_at, p_zone))
    from public.patient_consents x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'allergies' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, x.substance, x.severity, x.reaction, x.status, private.person_name(x.recorded_by), private.export_time(x.created_at, p_zone))
    from public.allergies x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'medical-history' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, x.category, x.description, x.onset, x.status, private.person_name(x.recorded_by), private.export_time(x.created_at, p_zone))
    from public.patient_medical_history x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'current-medicines' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, x.name, x.dosage, x.started_on, x.stopped_on, x.status, private.person_name(x.recorded_by), private.export_time(x.created_at, p_zone))
    from public.patient_medications x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'visits' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, private.person_name(x.doctor_id), private.export_time(x.started_at, p_zone), private.export_time(x.completed_at, p_zone), x.status, x.cancelled_reason)
    from public.consultations x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'signed-notes' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, private.export_time(c.started_at, p_zone), x.version, private.export_time(x.created_at, p_zone), x.author_name, x.reason,
      x.content #>> '{note,chief_complaint}', x.content #>> '{note,subjective}', x.content #>> '{note,objective}', x.content #>> '{note,assessment}', x.content #>> '{note,plan}', x.content #>> '{note,follow_up}',
      (select string_agg(concat_ws(' ', d.value ->> 'description', '(' || nullif(d.value ->> 'code', '') || ')', '[' || (d.value ->> 'status') || ']'), E'\n' order by d.ordinality) from jsonb_array_elements(x.content -> 'diagnoses') with ordinality d),
      (select string_agg(replace(v.key, '_', ' ') || ': ' || v.value, E'\n' order by v.key) from jsonb_each_text(x.content -> 'vitals') v),
      (select string_agg(concat_ws(', ', r.value ->> 'name', nullif(r.value ->> 'site', ''), nullif(r.value ->> 'performed_by', ''), nullif(r.value ->> 'outcome', '')), E'\n' order by r.ordinality) from jsonb_array_elements(x.content -> 'procedures') with ordinality r),
      private.describe_answers(private.template_questions(c.template_id), x.content -> 'answers'))
    from public.clinical_note_versions x join public.consultations c on c.clinic_id = x.clinic_id and c.id = x.consultation_id join public.patients p on p.clinic_id = c.clinic_id and p.id = c.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'prescriptions' then return query
    -- One row for each medicine, so the page is counted in medicines.
    select r.signed_at, x.id, jsonb_build_array(r.number, p.patient_number, p.full_name, private.person_name(r.doctor_id), private.export_time(r.signed_at, p_zone), r.status, r.void_reason,
      x.medicine, x.strength, x.dose, x.frequency, x.duration, x.quantity, x.instructions, r.advice)
    from public.prescriptions r join public.prescription_items x on x.clinic_id = r.clinic_id and x.prescription_id = r.id join public.patients p on p.clinic_id = r.clinic_id and p.id = r.patient_id
    where r.clinic_id = p_clinic_id and r.signed_at is not null and (r.signed_at, x.id) > (p_after_at, p_after_id) order by r.signed_at, x.id limit p_limit;
  when 'appointments' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, private.person_name(x.doctor_id), s.name, private.export_time(x.starts_at, p_zone), private.export_time(x.ends_at, p_zone), x.status, x.note, x.cancelled_reason, private.export_time(x.created_at, p_zone))
    from public.appointments x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id left join public.services s on s.clinic_id = x.clinic_id and s.id = x.service_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'waiting-room' then return query
    select x.created_at, x.id, jsonb_build_array(x.service_date, x.token_number, p.patient_number, p.full_name, private.person_name(x.doctor_id), x.appointment_id is null, x.is_urgent, x.status, private.export_time(x.called_at, p_zone), private.export_time(x.started_at, p_zone), private.export_time(x.finished_at, p_zone))
    from public.waiting_queue x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'invoices' then return query
    select x.issued_at, x.id, jsonb_build_array(x.number, p.patient_number, p.full_name, case when x.doctor_id is not null then private.person_name(x.doctor_id) end, private.export_time(x.issued_at, p_zone), x.status, x.void_reason,
      private.export_money(x.subtotal_minor), private.export_money(x.discount_minor), x.discount_reason, private.export_money(x.tax_minor), private.export_money(x.total_minor), x.note)
    from public.invoices x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and x.issued_at is not null and (x.issued_at, x.id) > (p_after_at, p_after_id) order by x.issued_at, x.id limit p_limit;
  when 'invoice-lines' then return query
    select i.issued_at, x.id, jsonb_build_array(i.number, x.description, x.quantity, private.export_money(x.unit_price_minor), private.export_money(x.total_minor))
    from public.invoices i join public.invoice_items x on x.clinic_id = i.clinic_id and x.invoice_id = i.id
    where i.clinic_id = p_clinic_id and i.issued_at is not null and (i.issued_at, x.id) > (p_after_at, p_after_id) order by i.issued_at, x.id limit p_limit;
  when 'payments' then return query
    -- One row for each invoice a payment or refund went to. Refunds are negative, so the column adds up.
    select x.created_at, x.id, jsonb_build_array(case when x.refund_id is null then 'payment' else 'refund' end, coalesce(r.number, y.number), y.number, i.number, p.patient_number, p.full_name,
      private.export_time(coalesce(r.refunded_at, y.received_at), p_zone), private.export_money(case when x.refund_id is null then abs(x.amount_minor) else -abs(x.amount_minor) end), coalesce(r.method, y.method),
      case when r.id is null then y.reference else r.reference end, r.reason, private.person_name(coalesce(r.refunded_by, y.received_by)))
    from public.payment_allocations x join public.payments y on y.clinic_id = x.clinic_id and y.id = x.payment_id join public.invoices i on i.clinic_id = x.clinic_id and i.id = x.invoice_id
      join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id left join public.refunds r on r.clinic_id = x.clinic_id and r.id = x.refund_id
    where x.clinic_id = p_clinic_id and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'intake-answers' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, v.name, private.export_time(x.submitted_at, p_zone), x.status, private.describe_answers(v.questions, x.answers))
    from public.intake_responses x join public.intake_form_versions v on v.clinic_id = x.clinic_id and v.id = x.form_version_id join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and x.submitted_at is not null and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  when 'documents' then return query
    select x.created_at, x.id, jsonb_build_array(p.patient_number, p.full_name, x.title, x.category, x.file_name, x.mime_type, x.size_bytes, x.archived, private.person_name(x.uploaded_by), private.export_time(x.uploaded_at, p_zone))
    from public.documents x join public.patients p on p.clinic_id = x.clinic_id and p.id = x.patient_id
    where x.clinic_id = p_clinic_id and x.uploaded_at is not null and (x.created_at, x.id) > (p_after_at, p_after_id) order by x.created_at, x.id limit p_limit;
  else raise exception 'EXPORT_NOT_FOUND' using errcode = 'P0001';
  end case;
end $$;

-- Asked for page by page, so a large clinic never has to fit in one answer.
create function public.read_clinic_export(p_clinic_id uuid, p_export_id uuid, p_kind text, p_after_at timestamptz, p_after_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_owner(p_clinic_id) then raise exception 'FORBIDDEN' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.clinic_exports e where e.id = p_export_id and e.clinic_id = p_clinic_id
      and e.requested_by = (select private.current_user_id())
      -- A download that began in time may finish.
      and e.expires_at > now() - case when p_after_id is null then interval '0' else interval '10 minutes' end) then
    raise exception 'EXPORT_EXPIRED' using errcode = 'P0001';
  end if;
  if p_after_id is null then
    perform private.write_audit(p_clinic_id, 'clinic.export_downloaded', 'clinic_exports', p_export_id, jsonb_build_object('file', left(p_kind, 40)));
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('at', x.at, 'id', x.id, 'cells', x.cells) order by x.at, x.id), '[]'::jsonb)
    from private.export_page(p_clinic_id, p_kind, private.clinic_timezone(p_clinic_id), coalesce(p_after_at, '-infinity'), coalesce(p_after_id, '00000000-0000-0000-0000-000000000000'), 1000) x);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('describe_answers', 'export_money', 'export_time', 'export_page'))
      or (n.nspname = 'public' and p.proname in ('start_clinic_export', 'read_clinic_export'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  grant execute on function public.read_clinic_export(uuid, uuid, text, timestamptz, uuid) to authenticated;
  grant execute on function public.start_clinic_export(uuid, uuid) to service_role;
end $$;
