-- The payments list sorted every payment the clinic ever took to show twenty.
-- Now each kind is read newest first from its index, and only counted in full.
create or replace function public.list_payments(p_clinic_id uuid, p_limit integer, p_offset integer)
returns table (id uuid, payment_id uuid, kind text, number text, patient_name text, patient_number text, method text, amount_minor bigint,
  happened_at timestamptz, person_name text, total bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_limit integer := least(greatest(p_limit, 1), 100);
  v_offset integer := greatest(p_offset, 0);
  v_total bigint;
begin
  perform private.require_permission(p_clinic_id, 'invoices.read');
  v_total := (select count(*) from public.payments p where p.clinic_id = p_clinic_id) + (select count(*) from public.refunds r where r.clinic_id = p_clinic_id);
  return query
  with page as (
    select x.* from (
      (select p.id, p.id as payment, 'payment'::text as entry, p.number, p.patient_id, p.method, p.amount_minor, p.received_at as at, p.received_by as person
        from public.payments p where p.clinic_id = p_clinic_id order by p.received_at desc, p.id limit v_offset + v_limit)
      union all
      (select r.id, r.payment_id, 'refund', r.number, r.patient_id, r.method, r.amount_minor, r.refunded_at, r.refunded_by
        from public.refunds r where r.clinic_id = p_clinic_id order by r.refunded_at desc, r.id limit v_offset + v_limit)
    ) x order by x.at desc, x.id limit v_limit offset v_offset
  )
  select g.id, g.payment, g.entry, g.number, p.full_name, p.patient_number, g.method, g.amount_minor, g.at, private.person_name(g.person), v_total
  from page g join public.patients p on p.clinic_id = p_clinic_id and p.id = g.patient_id order by g.at desc, g.id;
end $$;
