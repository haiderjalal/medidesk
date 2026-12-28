-- Phase 5: invoices, payments, receipts and refunds.
--
-- Amounts are whole paisa. A balance is always computed from what was invoiced, paid and
-- refunded, never stored. Everything is read and written through functions, so these tables
-- have no grants. Money that moved is never edited or deleted: a mistake is corrected by
-- another entry.

alter table public.clinic_counters drop constraint clinic_counters_kind_check;
alter table public.clinic_counters add constraint clinic_counters_kind_check
  check (kind in ('patient', 'invoice', 'prescription', 'receipt', 'refund'));

-- Starts a counter the first time it is used, so clinics that already exist need no change.
create or replace function private.next_number(p_clinic_id uuid, p_kind text, p_prefix text)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_number bigint;
begin
  insert into public.clinic_counters as c (clinic_id, kind, next_value) values (p_clinic_id, p_kind, 2)
  on conflict (clinic_id, kind) do update set next_value = c.next_value + 1
  returning c.next_value - 1 into strict v_number;
  return p_prefix || lpad(v_number::text, greatest(6, length(v_number::text)), '0');
end $$;

create table public.invoices (
  id uuid primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  appointment_id uuid,
  -- Whose work it was, for the report by doctor.
  doctor_id uuid,
  status text not null default 'draft' check (status in ('draft', 'issued', 'voided', 'discarded')),
  -- Given when issued, so numbers have no gaps.
  number text,
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  discount_reason text not null default '' check (char_length(discount_reason) <= 300),
  -- Not charged today. Kept so that charging it later does not change old invoices.
  tax_minor bigint not null default 0 check (tax_minor >= 0),
  total_minor bigint not null default 0 check (total_minor between 0 and 100000000000000),
  note text not null default '' check (char_length(note) <= 500),
  revision integer not null default 1,
  -- The clinic and patient as printed, fixed on issue.
  issued jsonb,
  issued_at timestamptz,
  issued_by uuid,
  voided_at timestamptz,
  voided_by uuid,
  void_reason text check (char_length(void_reason) <= 500),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, patient_id, id),
  unique (clinic_id, id),
  unique (clinic_id, number),
  check (discount_minor <= subtotal_minor and total_minor = subtotal_minor - discount_minor + tax_minor),
  check ((status in ('issued', 'voided')) = (number is not null and issued is not null and issued_at is not null and issued_by is not null)),
  check ((status = 'voided') = (voided_at is not null and voided_by is not null and void_reason is not null)),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict,
  foreign key (clinic_id, patient_id, appointment_id) references public.appointments (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, doctor_id) references public.doctor_profiles (clinic_id, user_id) on delete restrict
);
create index invoices_created_idx on public.invoices (clinic_id, created_at desc);
create index invoices_issued_idx on public.invoices (clinic_id, issued_at);
create index invoices_appointment_idx on public.invoices (clinic_id, patient_id, appointment_id);
create index invoices_doctor_idx on public.invoices (clinic_id, doctor_id);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  invoice_id uuid not null,
  sort_order integer not null,
  service_id uuid,
  description text not null check (char_length(btrim(description)) between 2 and 160),
  quantity integer not null check (quantity between 1 and 999),
  unit_price_minor bigint not null check (unit_price_minor between 0 and 100000000000),
  total_minor bigint generated always as (quantity * unit_price_minor) stored,
  unique (clinic_id, invoice_id, sort_order),
  foreign key (clinic_id, invoice_id) references public.invoices (clinic_id, id) on delete restrict,
  foreign key (clinic_id, service_id) references public.services (clinic_id, id) on delete restrict
);
create index invoice_items_service_idx on public.invoice_items (clinic_id, service_id);

create table public.payments (
  -- Chosen by the browser, so sending the same payment twice records it once.
  id uuid primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  number text not null,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null check (method in ('cash', 'card', 'bank_transfer', 'jazzcash', 'easypaisa', 'other')),
  reference text not null default '' check (char_length(reference) <= 80),
  issued jsonb not null,
  received_by uuid not null default auth.uid(),
  received_at timestamptz not null default now(),
  unique (clinic_id, patient_id, id),
  unique (clinic_id, number),
  check (method not in ('jazzcash', 'easypaisa') or btrim(reference) <> ''),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index payments_received_idx on public.payments (clinic_id, received_at desc);

create table public.refunds (
  id uuid primary key,
  clinic_id uuid not null,
  patient_id uuid not null,
  payment_id uuid not null,
  number text not null,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null check (method in ('cash', 'card', 'bank_transfer', 'jazzcash', 'easypaisa', 'other')),
  reference text not null default '' check (char_length(reference) <= 80),
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  refunded_by uuid not null default auth.uid(),
  refunded_at timestamptz not null default now(),
  unique (clinic_id, payment_id, id),
  unique (clinic_id, number),
  check (method not in ('jazzcash', 'easypaisa') or btrim(reference) <> ''),
  foreign key (clinic_id, patient_id, payment_id) references public.payments (clinic_id, patient_id, id) on delete restrict
);
create index refunds_payment_idx on public.refunds (clinic_id, patient_id, payment_id);
create index refunds_time_idx on public.refunds (clinic_id, refunded_at desc);

-- Which invoice each amount belongs to. The patient is part of both keys, so one patient's
-- payment can never settle another's invoice.
create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  payment_id uuid not null,
  invoice_id uuid not null,
  refund_id uuid,
  -- Negative when a refund takes it back.
  amount_minor bigint not null,
  created_at timestamptz not null default now(),
  check (case when refund_id is null then amount_minor > 0 else amount_minor < 0 end),
  foreign key (clinic_id, patient_id, payment_id) references public.payments (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, patient_id, invoice_id) references public.invoices (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, payment_id, refund_id) references public.refunds (clinic_id, payment_id, id) on delete restrict
);
create index payment_allocations_payment_idx on public.payment_allocations (clinic_id, patient_id, payment_id);
create index payment_allocations_invoice_idx on public.payment_allocations (clinic_id, patient_id, invoice_id) include (amount_minor);
create index payment_allocations_refund_idx on public.payment_allocations (clinic_id, payment_id, refund_id);

-- The journal: every change to what a patient owes, written with the change itself.
create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  kind text not null check (kind in ('invoice_issued', 'invoice_voided', 'payment', 'refund')),
  -- Added to what the patient owes: an invoice or refund is positive, a payment or void negative.
  amount_minor bigint not null,
  invoice_id uuid,
  payment_id uuid,
  refund_id uuid,
  actor_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  check (case kind
    when 'invoice_issued' then invoice_id is not null and payment_id is null and refund_id is null and amount_minor >= 0
    when 'invoice_voided' then invoice_id is not null and payment_id is null and refund_id is null and amount_minor <= 0
    when 'payment' then invoice_id is null and payment_id is not null and refund_id is null and amount_minor < 0
    else invoice_id is null and payment_id is not null and refund_id is not null and amount_minor > 0 end),
  foreign key (clinic_id, patient_id, invoice_id) references public.invoices (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, patient_id, payment_id) references public.payments (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, payment_id, refund_id) references public.refunds (clinic_id, payment_id, id) on delete restrict
);
create index financial_transactions_patient_idx on public.financial_transactions (clinic_id, patient_id) include (amount_minor);
create unique index financial_transactions_invoice_idx on public.financial_transactions (clinic_id, patient_id, invoice_id, kind);
create index financial_transactions_payment_idx on public.financial_transactions (clinic_id, patient_id, payment_id);
create index financial_transactions_refund_idx on public.financial_transactions (clinic_id, payment_id, refund_id);

-- ---------------------------------------------------------------------------
-- Freezing
-- ---------------------------------------------------------------------------
create function private.freeze_invoice()
returns trigger language plpgsql set search_path = ''
as $$
declare v_kept text[] := array['status', 'voided_at', 'voided_by', 'void_reason', 'updated_at'];
begin
  if tg_op = 'DELETE' or old.status in ('voided', 'discarded') then raise exception 'INVOICE_FINISHED' using errcode = 'P0001'; end if;
  if old.status = 'issued' and (new.status <> 'voided' or to_jsonb(new) - v_kept <> to_jsonb(old) - v_kept) then
    raise exception 'INVOICE_FINISHED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger freeze_issued before update or delete on public.invoices
  for each row execute function private.freeze_invoice();

create function private.freeze_invoice_items()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.invoices i where i.status <> 'draft'
      and ((tg_op <> 'INSERT' and i.clinic_id = old.clinic_id and i.id = old.invoice_id)
        or (tg_op <> 'DELETE' and i.clinic_id = new.clinic_id and i.id = new.invoice_id))
  ) then raise exception 'INVOICE_FINISHED' using errcode = 'P0001'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger freeze_issued before insert or update or delete on public.invoice_items
  for each row execute function private.freeze_invoice_items();

do $$
declare t text;
begin
  foreach t in array array['invoices', 'invoice_items', 'payments', 'refunds', 'payment_allocations', 'financial_transactions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('create trigger no_truncate before truncate on public.%I for each statement execute function private.reject_change()', t);
  end loop;
  foreach t in array array['payments', 'refunds', 'payment_allocations', 'financial_transactions'] loop
    execute format('create trigger append_only before update or delete on public.%I for each row execute function private.reject_change()', t);
  end loop;
end $$;
create trigger set_updated_at before update on public.invoices for each row execute function private.set_updated_at();
create trigger prevent_clinic_change before update on public.invoices for each row execute function private.prevent_clinic_change();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.invoice_paid(p_clinic_id uuid, p_patient_id uuid, p_invoice_id uuid)
returns bigint language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(a.amount_minor), 0)::bigint from public.payment_allocations a
  where a.clinic_id = p_clinic_id and a.patient_id = p_patient_id and a.invoice_id = p_invoice_id;
$$;

create function private.invoice_items_json(p_clinic_id uuid, p_invoice_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('service_id', i.service_id, 'description', i.description, 'quantity', i.quantity,
    'unit_price_minor', i.unit_price_minor) order by i.sort_order), '[]'::jsonb)
  from public.invoice_items i where i.clinic_id = p_clinic_id and i.invoice_id = p_invoice_id;
$$;

create function private.billing_parties(p_clinic_id uuid, p_patient_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'clinic', jsonb_build_object('name', c.name, 'phone', coalesce(c.phone, ''), 'address', concat_ws(', ', nullif(btrim(c.address), ''), nullif(btrim(c.city), ''))),
    'patient', jsonb_build_object('name', p.full_name, 'number', p.patient_number))
  from public.clinics c join public.patients p on p.clinic_id = c.id and p.id = p_patient_id where c.id = p_clinic_id;
$$;

create function private.lock_invoice(p_clinic_id uuid, p_id uuid)
returns public.invoices language plpgsql security definer set search_path = ''
as $$
declare v_row public.invoices;
begin
  select * into v_row from public.invoices where clinic_id = p_clinic_id and id = p_id for update;
  if not found then raise exception 'INVOICE_NOT_FOUND' using errcode = 'P0001'; end if;
  return v_row;
end $$;

-- Amounts for several invoices, as [{"invoice_id": ..., "amount_minor": ...}].
create function private.checked_allocations(p_allocations jsonb)
returns table (invoice_id uuid, amount_minor bigint)
language plpgsql immutable set search_path = ''
as $$
begin
  if jsonb_typeof(p_allocations) is distinct from 'array' or jsonb_array_length(p_allocations) not between 1 and 50 then
    raise exception 'invalid allocations' using errcode = '22023';
  end if;
  return query select x.invoice_id, x.amount_minor from jsonb_to_recordset(p_allocations) as x (invoice_id uuid, amount_minor bigint);
  if exists (select 1 from jsonb_to_recordset(p_allocations) as x (invoice_id uuid, amount_minor bigint)
             where x.invoice_id is null or x.amount_minor is null or x.amount_minor <= 0 or x.amount_minor > 100000000000000)
    or (select count(distinct x ->> 'invoice_id') from jsonb_array_elements(p_allocations) x) <> jsonb_array_length(p_allocations)
  then raise exception 'invalid allocations' using errcode = '22023'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------------

-- Creates (revision 0) or changes a draft, and issues it when asked. Returns the new revision.
create function public.save_invoice(
  p_clinic_id uuid, p_invoice_id uuid, p_revision integer, p_patient_id uuid, p_appointment_id uuid, p_doctor_id uuid,
  p_items jsonb, p_discount_minor bigint, p_discount_reason text, p_note text, p_issue boolean
) returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.invoices; v_items jsonb; v_subtotal bigint; v_discount bigint := coalesce(p_discount_minor, 0);
  v_reason text := coalesce(btrim(p_discount_reason), ''); v_note text := coalesce(btrim(p_note), '');
  v_status text := case when p_issue then 'issued' else 'draft' end;
begin
  perform private.require_permission(p_clinic_id, 'invoices.create');
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 50 then
    raise exception 'invalid items' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('service_id', (x.item ->> 'service_id')::uuid, 'description', btrim(x.item ->> 'description'),
      'quantity', (x.item ->> 'quantity')::integer, 'unit_price_minor', (x.item ->> 'unit_price_minor')::bigint) order by x.n), '[]'::jsonb),
    coalesce(sum((x.item ->> 'quantity')::bigint * (x.item ->> 'unit_price_minor')::bigint), 0)
  into v_items, v_subtotal from jsonb_array_elements(p_items) with ordinality as x (item, n);

  if p_revision = 0 then
    if not exists (select 1 from public.patients p where p.clinic_id = p_clinic_id and p.id = p_patient_id) then
      raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001';
    end if;
    if p_appointment_id is not null and not exists (
      select 1 from public.appointments a where a.clinic_id = p_clinic_id and a.patient_id = p_patient_id and a.id = p_appointment_id
    ) then raise exception 'APPOINTMENT_NOT_FOUND' using errcode = 'P0001'; end if;
    insert into public.invoices (id, clinic_id, patient_id, appointment_id, revision)
    values (p_invoice_id, p_clinic_id, p_patient_id, p_appointment_id, 0) on conflict (id) do nothing;
  end if;
  v_row := private.lock_invoice(p_clinic_id, p_invoice_id);

  -- The same request again, because its answer never arrived, changes nothing.
  if v_row.revision = p_revision + 1 and v_row.status = v_status
    and v_row.patient_id = p_patient_id and v_row.discount_minor = v_discount and v_row.discount_reason = v_reason and v_row.note = v_note
    and v_row.doctor_id is not distinct from p_doctor_id and private.invoice_items_json(p_clinic_id, v_row.id) = v_items
  then return v_row.revision; end if;
  if v_row.status <> 'draft' then raise exception 'INVOICE_FINISHED' using errcode = 'P0001'; end if;
  if v_row.revision is distinct from p_revision then raise exception 'DRAFT_CHANGED' using errcode = 'P0001'; end if;

  -- A service is charged at its fee. Charging less is a discount, which needs a reason.
  if exists (
    select 1 from jsonb_to_recordset(v_items) as x (service_id uuid, unit_price_minor bigint)
    where x.service_id is not null and not exists (
      select 1 from public.services s where s.clinic_id = p_clinic_id and s.id = x.service_id and s.fee_minor = x.unit_price_minor)
  ) then raise exception 'PRICE_CHANGED' using errcode = 'P0001'; end if;
  if v_discount < 0 or v_discount > v_subtotal then raise exception 'DISCOUNT_TOO_LARGE' using errcode = 'P0001'; end if;
  if p_doctor_id is not null and not exists (
    select 1 from public.doctor_profiles d where d.clinic_id = p_clinic_id and d.user_id = p_doctor_id
  ) then raise exception 'DOCTOR_UNAVAILABLE' using errcode = 'P0001'; end if;

  delete from public.invoice_items where clinic_id = p_clinic_id and invoice_id = v_row.id;
  insert into public.invoice_items (clinic_id, invoice_id, sort_order, service_id, description, quantity, unit_price_minor)
  select p_clinic_id, v_row.id, x.n, (x.item ->> 'service_id')::uuid, x.item ->> 'description', (x.item ->> 'quantity')::integer, (x.item ->> 'unit_price_minor')::bigint
  from jsonb_array_elements(v_items) with ordinality as x (item, n);
  update public.invoices set doctor_id = p_doctor_id, subtotal_minor = v_subtotal, discount_minor = v_discount, discount_reason = v_reason,
    total_minor = v_subtotal - v_discount, note = v_note, revision = revision + 1
  where id = v_row.id;
  if not p_issue then return p_revision + 1; end if;

  if v_items = '[]'::jsonb then raise exception 'INVOICE_EMPTY' using errcode = 'P0001'; end if;
  if v_discount > 0 and char_length(v_reason) < 5 then raise exception 'DISCOUNT_REASON_REQUIRED' using errcode = 'P0001'; end if;
  update public.invoices set status = 'issued', number = private.next_number(p_clinic_id, 'invoice', 'INV-'), issued_at = now(), issued_by = auth.uid(),
    issued = private.billing_parties(p_clinic_id, v_row.patient_id)
  where id = v_row.id;
  insert into public.financial_transactions (clinic_id, patient_id, kind, amount_minor, invoice_id)
  values (p_clinic_id, v_row.patient_id, 'invoice_issued', v_subtotal - v_discount, v_row.id);
  perform private.write_audit(p_clinic_id, 'invoice.issued', 'invoices', v_row.id);
  if v_discount > 0 then perform private.write_audit(p_clinic_id, 'invoice.discounted', 'invoices', v_row.id); end if;
  return p_revision + 1;
end $$;

create function public.discard_invoice(p_clinic_id uuid, p_invoice_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.invoices;
begin
  perform private.require_permission(p_clinic_id, 'invoices.create');
  v_row := private.lock_invoice(p_clinic_id, p_invoice_id);
  if v_row.status <> 'draft' then raise exception 'INVOICE_FINISHED' using errcode = 'P0001'; end if;
  update public.invoices set status = 'discarded' where id = v_row.id;
end $$;

create function public.void_invoice(p_clinic_id uuid, p_invoice_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_row public.invoices;
begin
  perform private.require_permission(p_clinic_id, 'invoices.create');
  v_row := private.lock_invoice(p_clinic_id, p_invoice_id);
  if v_row.status <> 'issued' then raise exception 'INVOICE_NOT_OPEN' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
  if private.invoice_paid(p_clinic_id, v_row.patient_id, v_row.id) <> 0 then raise exception 'INVOICE_HAS_PAYMENT' using errcode = 'P0001'; end if;
  update public.invoices set status = 'voided', voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason) where id = v_row.id;
  insert into public.financial_transactions (clinic_id, patient_id, kind, amount_minor, invoice_id)
  values (p_clinic_id, v_row.patient_id, 'invoice_voided', -v_row.total_minor, v_row.id);
  perform private.write_audit(p_clinic_id, 'invoice.voided', 'invoices', v_row.id);
end $$;

-- ---------------------------------------------------------------------------
-- Money in and out. Invoices are locked in the same order everywhere, before anything is
-- checked, so two people paying at once wait for each other instead of paying twice.
-- ---------------------------------------------------------------------------
create function public.record_payment(
  p_clinic_id uuid, p_payment_id uuid, p_patient_id uuid, p_method text, p_reference text, p_allocations jsonb
) returns void language plpgsql security definer set search_path = ''
as $$
declare v_amount bigint; v_count integer; v_found integer; v_previous public.payments;
begin
  perform private.require_permission(p_clinic_id, 'payments.record');
  select sum(a.amount_minor), count(*) into v_amount, v_count from private.checked_allocations(p_allocations) a;
  perform 1 from public.invoices i where i.clinic_id = p_clinic_id and i.patient_id = p_patient_id
    and i.id in (select a.invoice_id from private.checked_allocations(p_allocations) a) order by i.id for update;
  get diagnostics v_found = row_count;
  if v_found <> v_count then raise exception 'INVOICE_NOT_FOUND' using errcode = 'P0001'; end if;

  select * into v_previous from public.payments where clinic_id = p_clinic_id and id = p_payment_id;
  if found then
    if v_previous.patient_id = p_patient_id and v_previous.amount_minor = v_amount and v_previous.method = p_method then return; end if;
    raise exception 'ALREADY_RECORDED' using errcode = 'P0001';
  end if;
  if p_method in ('jazzcash', 'easypaisa') and btrim(coalesce(p_reference, '')) = '' then raise exception 'REFERENCE_REQUIRED' using errcode = 'P0001'; end if;
  if exists (
    select 1 from private.checked_allocations(p_allocations) a join public.invoices i on i.clinic_id = p_clinic_id and i.id = a.invoice_id
    where i.status <> 'issued'
  ) then raise exception 'INVOICE_NOT_OPEN' using errcode = 'P0001'; end if;
  if exists (
    select 1 from private.checked_allocations(p_allocations) a join public.invoices i on i.clinic_id = p_clinic_id and i.id = a.invoice_id
    where a.amount_minor > i.total_minor - private.invoice_paid(p_clinic_id, p_patient_id, i.id)
  ) then raise exception 'OVERPAID' using errcode = 'P0001'; end if;

  insert into public.payments (id, clinic_id, patient_id, number, amount_minor, method, reference, issued)
  values (p_payment_id, p_clinic_id, p_patient_id, private.next_number(p_clinic_id, 'receipt', 'RCT-'), v_amount, p_method,
    btrim(coalesce(p_reference, '')), private.billing_parties(p_clinic_id, p_patient_id));
  insert into public.payment_allocations (clinic_id, patient_id, payment_id, invoice_id, amount_minor)
  select p_clinic_id, p_patient_id, p_payment_id, a.invoice_id, a.amount_minor from private.checked_allocations(p_allocations) a;
  insert into public.financial_transactions (clinic_id, patient_id, kind, amount_minor, payment_id)
  values (p_clinic_id, p_patient_id, 'payment', -v_amount, p_payment_id);
  perform private.write_audit(p_clinic_id, 'payment.recorded', 'payments', p_payment_id);
end $$;

create function public.record_refund(
  p_clinic_id uuid, p_refund_id uuid, p_payment_id uuid, p_method text, p_reference text, p_reason text, p_allocations jsonb
) returns void language plpgsql security definer set search_path = ''
as $$
declare v_payment public.payments; v_previous public.refunds; v_amount bigint;
begin
  perform private.require_permission(p_clinic_id, 'refunds.approve');
  select * into v_payment from public.payments where clinic_id = p_clinic_id and id = p_payment_id;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0001'; end if;
  select sum(a.amount_minor) into v_amount from private.checked_allocations(p_allocations) a;
  perform 1 from public.invoices i where i.clinic_id = p_clinic_id and i.patient_id = v_payment.patient_id
    and i.id in (select a.invoice_id from private.checked_allocations(p_allocations) a) order by i.id for update;

  select * into v_previous from public.refunds where clinic_id = p_clinic_id and id = p_refund_id;
  if found then
    if v_previous.payment_id = p_payment_id and v_previous.amount_minor = v_amount and v_previous.method = p_method then return; end if;
    raise exception 'ALREADY_RECORDED' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;
  if p_method in ('jazzcash', 'easypaisa') and btrim(coalesce(p_reference, '')) = '' then raise exception 'REFERENCE_REQUIRED' using errcode = 'P0001'; end if;
  -- What is left of this payment on each invoice.
  if exists (
    select 1 from private.checked_allocations(p_allocations) a
    where a.amount_minor > coalesce((select sum(x.amount_minor) from public.payment_allocations x
      where x.clinic_id = p_clinic_id and x.patient_id = v_payment.patient_id and x.payment_id = p_payment_id and x.invoice_id = a.invoice_id), 0)
  ) then raise exception 'REFUND_TOO_LARGE' using errcode = 'P0001'; end if;

  insert into public.refunds (id, clinic_id, patient_id, payment_id, number, amount_minor, method, reference, reason)
  values (p_refund_id, p_clinic_id, v_payment.patient_id, p_payment_id, private.next_number(p_clinic_id, 'refund', 'RFD-'), v_amount, p_method,
    btrim(coalesce(p_reference, '')), btrim(p_reason));
  insert into public.payment_allocations (clinic_id, patient_id, payment_id, invoice_id, refund_id, amount_minor)
  select p_clinic_id, v_payment.patient_id, p_payment_id, a.invoice_id, p_refund_id, -a.amount_minor from private.checked_allocations(p_allocations) a;
  insert into public.financial_transactions (clinic_id, patient_id, kind, amount_minor, payment_id, refund_id)
  values (p_clinic_id, v_payment.patient_id, 'refund', v_amount, p_payment_id, p_refund_id);
  perform private.write_audit(p_clinic_id, 'refund.recorded', 'refunds', p_refund_id);
end $$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------
create function public.list_invoices(
  p_clinic_id uuid, p_state text, p_query text, p_patient_id uuid, p_appointment_id uuid, p_limit integer, p_offset integer
) returns table (id uuid, number text, status text, patient_id uuid, patient_name text, patient_number text,
  total_minor bigint, paid_minor bigint, created_at timestamptz, issued_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = ''
-- The filters are optional, so one plan reused for every combination would be very slow.
set plan_cache_mode = 'force_custom_plan'
as $$
declare v_query text := '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  perform private.require_permission(p_clinic_id, 'invoices.read');
  return query
  with page as (
    select i.id, i.created_at, count(*) over () as all_rows
    from public.invoices i
    -- Added up once for all invoices, and only when the answer depends on it.
    left join (
      select a.invoice_id, sum(a.amount_minor) as paid from public.payment_allocations a
      where a.clinic_id = p_clinic_id and p_state in ('unpaid', 'paid') and (p_patient_id is null or a.patient_id = p_patient_id) group by a.invoice_id
    ) s on s.invoice_id = i.id
    where i.clinic_id = p_clinic_id and i.status <> 'discarded'
      and (p_patient_id is null or i.patient_id = p_patient_id)
      and (p_appointment_id is null or i.appointment_id = p_appointment_id)
      and (v_query = '%%' or i.number ilike v_query or i.patient_id in (
        select p.id from public.patients p where p.clinic_id = p_clinic_id and (p.full_name ilike v_query or p.patient_number ilike v_query)))
      and case p_state
        when 'draft' then i.status = 'draft'
        when 'voided' then i.status = 'voided'
        when 'unpaid' then i.status = 'issued' and i.total_minor > coalesce(s.paid, 0)
        when 'paid' then i.status = 'issued' and i.total_minor <= coalesce(s.paid, 0)
        else true end
    order by i.created_at desc, i.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select i.id, i.number, i.status, i.patient_id, p.full_name, p.patient_number, i.total_minor,
    private.invoice_paid(i.clinic_id, i.patient_id, i.id), i.created_at, i.issued_at, g.all_rows
  from page g join public.invoices i on i.clinic_id = p_clinic_id and i.id = g.id
  join public.patients p on p.clinic_id = i.clinic_id and p.id = i.patient_id
  order by i.created_at desc, i.id;
end $$;

create function public.open_invoice(p_clinic_id uuid, p_invoice_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_row public.invoices;
begin
  perform private.require_permission(p_clinic_id, 'invoices.read');
  select * into v_row from public.invoices where clinic_id = p_clinic_id and id = p_invoice_id and status <> 'discarded';
  if not found then return null; end if;
  return jsonb_build_object(
    'id', v_row.id, 'patient_id', v_row.patient_id, 'appointment_id', v_row.appointment_id, 'doctor_id', v_row.doctor_id,
    'doctor_name', case when v_row.doctor_id is not null then private.person_name(v_row.doctor_id) end,
    'patient', private.billing_parties(p_clinic_id, v_row.patient_id) -> 'patient',
    'status', v_row.status, 'number', v_row.number, 'revision', v_row.revision, 'note', v_row.note,
    'subtotal_minor', v_row.subtotal_minor, 'discount_minor', v_row.discount_minor, 'discount_reason', v_row.discount_reason,
    'tax_minor', v_row.tax_minor, 'total_minor', v_row.total_minor,
    'paid_minor', private.invoice_paid(p_clinic_id, v_row.patient_id, v_row.id),
    'issued', v_row.issued, 'issued_at', v_row.issued_at,
    'issued_by', case when v_row.issued_by is not null then private.person_name(v_row.issued_by) end,
    'voided_at', v_row.voided_at, 'void_reason', v_row.void_reason,
    'voided_by', case when v_row.voided_by is not null then private.person_name(v_row.voided_by) end,
    'items', private.invoice_items_json(p_clinic_id, v_row.id),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'number', p.number, 'method', p.method, 'received_at', p.received_at,
        'amount_minor', x.paid, 'refunded_minor', x.refunded) order by p.received_at, p.id)
      from (
        select a.payment_id, coalesce(sum(a.amount_minor) filter (where a.refund_id is null), 0) as paid,
          coalesce(-sum(a.amount_minor) filter (where a.refund_id is not null), 0) as refunded
        from public.payment_allocations a
        where a.clinic_id = p_clinic_id and a.patient_id = v_row.patient_id and a.invoice_id = v_row.id group by a.payment_id
      ) x join public.payments p on p.clinic_id = p_clinic_id and p.id = x.payment_id), '[]'::jsonb));
end $$;

create function public.open_payment(p_clinic_id uuid, p_payment_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_row public.payments;
begin
  perform private.require_permission(p_clinic_id, 'invoices.read');
  select * into v_row from public.payments where clinic_id = p_clinic_id and id = p_payment_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', v_row.id, 'patient_id', v_row.patient_id, 'number', v_row.number, 'amount_minor', v_row.amount_minor, 'method', v_row.method,
    'reference', v_row.reference, 'issued', v_row.issued, 'received_at', v_row.received_at, 'received_by', private.person_name(v_row.received_by),
    'invoices', (
      select jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'amount_minor', x.paid, 'refundable_minor', x.remaining) order by i.issued_at, i.id)
      from (
        select a.invoice_id, sum(a.amount_minor) filter (where a.refund_id is null) as paid, sum(a.amount_minor) as remaining
        from public.payment_allocations a
        where a.clinic_id = p_clinic_id and a.patient_id = v_row.patient_id and a.payment_id = v_row.id group by a.invoice_id
      ) x join public.invoices i on i.clinic_id = p_clinic_id and i.id = x.invoice_id),
    'refunds', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'number', r.number, 'amount_minor', r.amount_minor, 'method', r.method, 'reference', r.reference,
        'reason', r.reason, 'refunded_at', r.refunded_at, 'refunded_by', private.person_name(r.refunded_by)) order by r.refunded_at, r.id)
      from public.refunds r where r.clinic_id = p_clinic_id and r.patient_id = v_row.patient_id and r.payment_id = v_row.id), '[]'::jsonb));
end $$;

-- Payments and refunds together, newest first.
create function public.list_payments(p_clinic_id uuid, p_limit integer, p_offset integer)
returns table (id uuid, payment_id uuid, kind text, number text, patient_name text, patient_number text, method text, amount_minor bigint,
  happened_at timestamptz, person_name text, total bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'invoices.read');
  return query
  with page as (
    select x.*, count(*) over () as all_rows from (
      select p.id, p.id as payment, 'payment'::text as entry, p.number, p.patient_id, p.method, p.amount_minor, p.received_at as at, p.received_by as person
      from public.payments p where p.clinic_id = p_clinic_id
      union all
      select r.id, r.payment_id, 'refund', r.number, r.patient_id, r.method, r.amount_minor, r.refunded_at, r.refunded_by
      from public.refunds r where r.clinic_id = p_clinic_id
    ) x order by x.at desc, x.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select g.id, g.payment, g.entry, g.number, p.full_name, p.patient_number, g.method, g.amount_minor, g.at, private.person_name(g.person), g.all_rows
  from page g join public.patients p on p.clinic_id = p_clinic_id and p.id = g.patient_id order by g.at desc, g.id;
end $$;

create function public.get_patient_balance(p_clinic_id uuid, p_patient_id uuid)
returns bigint language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'invoices.read');
  return (select coalesce(sum(f.amount_minor), 0)::bigint from public.financial_transactions f
    where f.clinic_id = p_clinic_id and f.patient_id = p_patient_id);
end $$;

-- Days are the clinic's own days. What is owed is as of now, whatever period is chosen.
create function public.collection_report(p_clinic_id uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_zone text := private.clinic_timezone(p_clinic_id); v_from timestamptz; v_to timestamptz;
begin
  perform private.require_permission(p_clinic_id, 'reports.read');
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid period' using errcode = '22023'; end if;
  v_from := p_from::timestamp at time zone v_zone;
  v_to := (p_to + 1)::timestamp at time zone v_zone;
  return (
    with moved as (
      select (p.received_at at time zone v_zone)::date as day, p.method, p.received_by as person, p.amount_minor as received, 0::bigint as refunded
      from public.payments p where p.clinic_id = p_clinic_id and p.received_at >= v_from and p.received_at < v_to
      union all
      select (r.refunded_at at time zone v_zone)::date, r.method, r.refunded_by, 0, r.amount_minor
      from public.refunds r where r.clinic_id = p_clinic_id and r.refunded_at >= v_from and r.refunded_at < v_to
    ), billed as (
      select i.doctor_id, i.total_minor, i.discount_minor from public.invoices i
      where i.clinic_id = p_clinic_id and i.status = 'issued' and i.issued_at >= v_from and i.issued_at < v_to
    )
    select jsonb_build_object(
      'received_minor', coalesce((select sum(m.received) from moved m), 0), 'refunded_minor', coalesce((select sum(m.refunded) from moved m), 0),
      'invoice_count', (select count(*) from billed), 'invoiced_minor', coalesce((select sum(b.total_minor) from billed b), 0),
      'discount_minor', coalesce((select sum(b.discount_minor) from billed b), 0),
      'outstanding_minor', coalesce((select sum(f.amount_minor) from public.financial_transactions f where f.clinic_id = p_clinic_id), 0),
      'by_method', coalesce((select jsonb_agg(jsonb_build_object('key', g.method, 'received_minor', g.received, 'refunded_minor', g.refunded) order by g.received desc, g.method)
        from (select m.method, sum(m.received) as received, sum(m.refunded) as refunded from moved m group by m.method) g), '[]'::jsonb),
      'by_day', coalesce((select jsonb_agg(jsonb_build_object('key', g.day, 'received_minor', g.received, 'refunded_minor', g.refunded) order by g.day desc)
        from (select m.day, sum(m.received) as received, sum(m.refunded) as refunded from moved m group by m.day) g), '[]'::jsonb),
      'by_person', coalesce((select jsonb_agg(jsonb_build_object('key', private.person_name(g.person), 'received_minor', g.received, 'refunded_minor', g.refunded) order by g.received desc, g.person)
        from (select m.person, sum(m.received) as received, sum(m.refunded) as refunded from moved m group by m.person) g), '[]'::jsonb),
      'by_doctor', coalesce((select jsonb_agg(jsonb_build_object('key', case when g.doctor_id is null then 'No doctor chosen' else private.person_name(g.doctor_id) end,
          'invoiced_minor', g.invoiced, 'invoice_count', g.invoices) order by g.invoiced desc, g.doctor_id)
        from (select b.doctor_id, sum(b.total_minor) as invoiced, count(*) as invoices from billed b group by b.doctor_id) g), '[]'::jsonb)));
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('next_number', 'freeze_invoice', 'freeze_invoice_items', 'invoice_paid', 'invoice_items_json', 'billing_parties',
        'lock_invoice', 'checked_allocations'))
      or (n.nspname = 'public' and p.proname in ('save_invoice', 'discard_invoice', 'void_invoice', 'record_payment', 'record_refund', 'list_invoices',
        'open_invoice', 'open_payment', 'list_payments', 'get_patient_balance', 'collection_report'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
