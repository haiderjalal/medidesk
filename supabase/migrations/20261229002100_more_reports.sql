-- Phase 7, part 2: reports on visits, unpaid balances and clinical work.
-- Days are the clinic's own days. Diagnoses and procedures are only counted, never tied to a patient.

create function private.report_period(p_clinic_id uuid, p_from date, p_to date)
returns tstzrange language plpgsql stable security definer set search_path = ''
as $$
declare v_zone text := private.clinic_timezone(p_clinic_id);
begin
  perform private.require_permission(p_clinic_id, 'reports.read');
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid period' using errcode = '22023'; end if;
  return tstzrange(p_from::timestamp at time zone v_zone, (p_to + 1)::timestamp at time zone v_zone, '[)');
end $$;

create function public.activity_report(p_clinic_id uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_period tstzrange := private.report_period(p_clinic_id, p_from, p_to); v_zone text := private.clinic_timezone(p_clinic_id);
begin
  return (
    with visits as (
      select a.doctor_id, a.service_id, a.status, a.starts_at, 0 as walk_in from public.appointments a
      where a.clinic_id = p_clinic_id and a.starts_at >= lower(v_period) and a.starts_at < upper(v_period)
      union all
      select q.doctor_id, null, case q.status when 'completed' then 'completed' when 'left' then 'left' else 'waiting' end, q.created_at, 1 from public.waiting_queue q
      where q.clinic_id = p_clinic_id and q.appointment_id is null and q.service_date between p_from and p_to
    )
    select jsonb_build_object(
      'booked', (select count(*) from visits v where v.walk_in = 0), 'walk_ins', (select count(*) from visits v where v.walk_in = 1),
      'completed', (select count(*) from visits v where v.status = 'completed'),
      'cancelled', (select count(*) from visits v where v.status = 'cancelled'), 'no_show', (select count(*) from visits v where v.status = 'no_show'),
      'new_patients', (select count(*) from public.patients p where p.clinic_id = p_clinic_id and p.created_at >= lower(v_period) and p.created_at < upper(v_period)),
      'by_doctor', coalesce((select jsonb_agg(jsonb_build_object('key', private.person_name(g.doctor_id), 'booked', g.booked, 'walk_ins', g.walk_ins, 'completed', g.completed,
          'cancelled', g.cancelled, 'no_show', g.no_show) order by g.completed desc, g.doctor_id)
        from (select v.doctor_id, count(*) filter (where v.walk_in = 0) as booked, sum(v.walk_in) as walk_ins, count(*) filter (where v.status = 'completed') as completed,
            count(*) filter (where v.status = 'cancelled') as cancelled, count(*) filter (where v.status = 'no_show') as no_show
          from visits v group by v.doctor_id) g), '[]'::jsonb),
      'by_service', coalesce((select jsonb_agg(jsonb_build_object('key', s.name, 'booked', g.booked, 'completed', g.completed) order by g.booked desc, s.name)
        from (select v.service_id, count(*) as booked, count(*) filter (where v.status = 'completed') as completed from visits v where v.walk_in = 0 group by v.service_id) g
        join public.services s on s.clinic_id = p_clinic_id and s.id = g.service_id), '[]'::jsonb),
      -- 1 is Monday.
      'by_weekday', coalesce((select jsonb_agg(jsonb_build_object('weekday', g.weekday, 'visits', g.visits) order by g.weekday)
        from (select extract(isodow from v.starts_at at time zone v_zone)::integer as weekday, count(*) as visits from visits v
          where v.status not in ('cancelled', 'no_show') group by 1) g), '[]'::jsonb),
      -- Before any discount, which belongs to the invoice and not to a line of it.
      'charged', coalesce((select jsonb_agg(jsonb_build_object('key', coalesce(s.name, 'Other items'), 'quantity', g.quantity, 'total_minor', g.total) order by g.total desc, s.name)
        from (select i.service_id, sum(i.quantity) as quantity, sum(i.total_minor) as total from public.invoices n
          join public.invoice_items i on i.clinic_id = n.clinic_id and i.invoice_id = n.id
          where n.clinic_id = p_clinic_id and n.status = 'issued' and n.issued_at >= lower(v_period) and n.issued_at < upper(v_period) group by i.service_id) g
        left join public.services s on s.clinic_id = p_clinic_id and s.id = g.service_id), '[]'::jsonb)));
end $$;

-- Patients who owe money now, the largest amount first.
create function public.unpaid_report(p_clinic_id uuid, p_limit integer, p_offset integer)
returns table (patient_id uuid, patient_name text, patient_number text, phone text, owed_minor bigint, oldest_unpaid timestamptz, total bigint, total_owed_minor bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'reports.read');
  perform private.require_permission(p_clinic_id, 'patients.read');
  return query
  with owing as (
    select f.patient_id as id, sum(f.amount_minor)::bigint as owed from public.financial_transactions f
    where f.clinic_id = p_clinic_id group by f.patient_id having sum(f.amount_minor) > 0
  ), page as (
    select o.id, o.owed, count(*) over () as all_rows, (sum(o.owed) over ())::bigint as all_owed from owing o
    order by o.owed desc, o.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select p.id, p.full_name, p.patient_number, p.phone_e164, g.owed, (
      select min(i.issued_at) from public.invoices i
      where i.clinic_id = p_clinic_id and i.patient_id = p.id and i.status = 'issued'
        and i.total_minor > private.invoice_paid(p_clinic_id, p.id, i.id)), g.all_rows, g.all_owed
  from page g join public.patients p on p.clinic_id = p_clinic_id and p.id = g.id
  order by g.owed desc, g.id;
end $$;

-- From the newest version of each signed note.
create function public.clinical_report(p_clinic_id uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_period tstzrange := private.report_period(p_clinic_id, p_from, p_to);
begin
  perform private.require_permission(p_clinic_id, 'consultations.read');
  return (
    with seen as (
      select c.id, c.doctor_id, c.patient_id, v.content from public.consultations c
      cross join lateral (select n.content from public.clinical_note_versions n
        where n.clinic_id = c.clinic_id and n.consultation_id = c.id order by n.version desc limit 1) v
      where c.clinic_id = p_clinic_id and c.status = 'completed' and c.started_at >= lower(v_period) and c.started_at < upper(v_period)
    ), found as (
      select 'diagnosis' as kind, s.id, btrim(d ->> 'description') as name from seen s cross join lateral jsonb_array_elements(s.content -> 'diagnoses') d where d ->> 'status' <> 'ruled_out'
      union all
      select 'procedure', s.id, btrim(d ->> 'name') from seen s cross join lateral jsonb_array_elements(coalesce(s.content -> 'procedures', '[]'::jsonb)) d
    ), counted as (
      select f.kind, min(f.name) as name, count(distinct f.id) as visits, row_number() over (partition by f.kind order by count(distinct f.id) desc, lower(min(f.name))) as place
      from found f group by f.kind, lower(f.name)
    )
    select jsonb_build_object(
      'signed_visits', (select count(*) from seen), 'patients', (select count(distinct s.patient_id) from seen s),
      'prescriptions', (select count(*) from public.prescriptions r where r.clinic_id = p_clinic_id and r.status = 'signed' and r.signed_at >= lower(v_period) and r.signed_at < upper(v_period)),
      'by_doctor', coalesce((select jsonb_agg(jsonb_build_object('key', private.person_name(g.doctor_id), 'visits', g.visits, 'patients', g.patients) order by g.visits desc, g.doctor_id)
        from (select s.doctor_id, count(*) as visits, count(distinct s.patient_id) as patients from seen s group by s.doctor_id) g), '[]'::jsonb),
      'diagnoses', coalesce((select jsonb_agg(jsonb_build_object('key', c.name, 'visits', c.visits) order by c.place) from counted c where c.kind = 'diagnosis' and c.place <= 50), '[]'::jsonb),
      'procedures', coalesce((select jsonb_agg(jsonb_build_object('key', c.name, 'visits', c.visits) order by c.place) from counted c where c.kind = 'procedure' and c.place <= 50), '[]'::jsonb)));
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname = 'report_period') or (n.nspname = 'public' and p.proname in ('activity_report', 'unpaid_report', 'clinical_report'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
