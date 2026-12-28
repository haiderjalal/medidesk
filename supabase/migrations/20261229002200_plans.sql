-- Phase 7, part 3: plans, limits and subscription payments.
--
-- Clinics pay outside MediDesk. An administrator records the payment and says how
-- long it lasts. A full plan stops new people being added to the team, and nothing
-- else: patients, visits, records and the people already there are never blocked.

-- An absent limit means no limit.
alter table public.subscription_plans add constraint subscription_plans_limits_check check (
  jsonb_typeof(limits) = 'object' and limits - 'max_doctors' - 'max_staff' = '{}'::jsonb
  and coalesce((limits ->> 'max_doctors')::integer, 1) between 1 and 10000 and coalesce((limits ->> 'max_staff')::integer, 1) between 1 and 10000);
create unique index subscription_plans_name_idx on public.subscription_plans (lower(btrim(name)), billing_interval) where active;

create table public.subscription_payments (
  -- Chosen by the browser, so sending it twice records it once.
  id uuid primary key,
  clinic_id uuid not null,
  subscription_id uuid not null,
  plan_id uuid not null references public.subscription_plans (id) on delete restrict,
  amount_minor bigint not null check (amount_minor between 1 and 100000000000),
  currency text not null default 'PKR' check (currency ~ '^[A-Z]{3}$'),
  method text not null check (method in ('cash', 'card', 'bank_transfer', 'jazzcash', 'easypaisa', 'other')),
  reference text not null default '' check (char_length(reference) <= 80),
  paid_until timestamptz not null,
  recorded_by uuid not null,
  created_at timestamptz not null default now(),
  -- A mistake is cancelled with a reason, never deleted.
  voided_at timestamptz,
  voided_by uuid,
  void_reason text check (char_length(btrim(void_reason)) between 5 and 500),
  check ((voided_at is null) = (void_reason is null) and (voided_at is null) = (voided_by is null)),
  foreign key (clinic_id, subscription_id) references public.subscriptions (clinic_id, id) on delete restrict
);
create index subscription_payments_subscription_idx on public.subscription_payments (clinic_id, subscription_id);
create index subscription_payments_plan_idx on public.subscription_payments (plan_id);
create index subscription_payments_created_idx on public.subscription_payments (created_at desc);
alter table public.subscription_payments enable row level security;
revoke all on public.subscription_payments from public, anon, authenticated;

create function private.protect_subscription_payment()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or old.voided_at is not null
    or (to_jsonb(new) - 'voided_at' - 'voided_by' - 'void_reason') is distinct from (to_jsonb(old) - 'voided_at' - 'voided_by' - 'void_reason') then
    raise exception 'recorded payments cannot be changed' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger protect_payment before update or delete on public.subscription_payments for each row execute function private.protect_subscription_payment();
create trigger no_truncate before truncate on public.subscription_payments for each statement execute function private.reject_change();

-- ---------------------------------------------------------------------------
-- Limits
-- ---------------------------------------------------------------------------

-- Null when the plan sets none.
create function private.plan_limit(p_clinic_id uuid, p_key text)
returns integer language sql stable security definer set search_path = ''
as $$
  select (p.limits ->> p_key)::integer from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
  where s.clinic_id = p_clinic_id and s.status <> 'cancelled';
$$;

create function private.count_staff(p_clinic_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$ select count(*)::integer from public.clinic_members m where m.clinic_id = p_clinic_id and m.status = 'active'; $$;

create function private.count_doctors(p_clinic_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.doctor_profiles d join public.clinic_members m on m.clinic_id = d.clinic_id and m.user_id = d.user_id
  where d.clinic_id = p_clinic_id and d.active and m.status = 'active';
$$;

-- On the tables, so that no way of adding someone can miss it. Only becoming active is checked:
-- a clinic already over the limit, after changing plan, keeps everyone it has.
create function private.enforce_plan_limits()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_was_active boolean := false; v_is_active boolean;
begin
  if tg_table_name = 'clinic_members' then
    v_is_active := new.status = 'active';
    if tg_op = 'UPDATE' then v_was_active := old.status = 'active'; end if;
  else
    v_is_active := new.active;
    if tg_op = 'UPDATE' then v_was_active := old.active; end if;
  end if;
  if v_was_active or not v_is_active then return null; end if;
  -- Two people joining at once must not both take the last place.
  perform pg_advisory_xact_lock(hashtextextended('seats' || new.clinic_id::text, 0));
  if tg_table_name = 'clinic_members' and private.count_staff(new.clinic_id) > private.plan_limit(new.clinic_id, 'max_staff') then
    raise exception 'PLAN_LIMIT_STAFF' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.doctor_profiles d where d.clinic_id = new.clinic_id and d.user_id = new.user_id and d.active)
    and private.count_doctors(new.clinic_id) > private.plan_limit(new.clinic_id, 'max_doctors') then
    raise exception 'PLAN_LIMIT_DOCTORS' using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger enforce_plan_limits after insert or update of status on public.clinic_members for each row execute function private.enforce_plan_limits();
create trigger enforce_plan_limits after insert or update of active on public.doctor_profiles for each row execute function private.enforce_plan_limits();

-- Told when inviting, rather than when the invited person tries to join. Open invitations hold a place.
create function private.require_seat_for_invitation(p_clinic_id uuid, p_role_id uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
declare v_open integer; v_open_doctors integer;
begin
  select count(*), count(*) filter (where r.is_system_role and r.key = 'doctor') into v_open, v_open_doctors
  from public.clinic_invitations i join public.roles r on r.id = i.role_id
  where i.clinic_id = p_clinic_id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
  if private.count_staff(p_clinic_id) + v_open >= private.plan_limit(p_clinic_id, 'max_staff') then
    raise exception 'PLAN_LIMIT_STAFF' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.roles r where r.id = p_role_id and r.is_system_role and r.key = 'doctor')
    and private.count_doctors(p_clinic_id) + v_open_doctors >= private.plan_limit(p_clinic_id, 'max_doctors') then
    raise exception 'PLAN_LIMIT_DOCTORS' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.create_invitation(p_clinic_id uuid, p_email text, p_role_id uuid, p_token_hash text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_email text := lower(btrim(p_email));
begin
  perform private.require_permission(p_clinic_id, 'staff.manage');
  if not private.clinic_is_writable(p_clinic_id) then
    raise exception 'CLINIC_READ_ONLY' using errcode = 'P0001';
  end if;
  perform private.require_assignable_role(p_clinic_id, p_role_id);
  if exists (
    select 1 from public.clinic_members m join public.profiles p on p.id = m.user_id
    where m.clinic_id = p_clinic_id and p.email = v_email and m.status <> 'removed'
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;
  -- A new invitation replaces the open one, so an old link stops working.
  update public.clinic_invitations set revoked_at = now()
  where clinic_id = p_clinic_id and email = v_email and accepted_at is null and revoked_at is null;
  perform private.require_seat_for_invitation(p_clinic_id, p_role_id);
  insert into public.clinic_invitations (clinic_id, email, role_id, token_hash, invited_by, expires_at)
  values (p_clinic_id, v_email, p_role_id, p_token_hash, (select auth.uid()), now() + interval '7 days')
  returning id into v_id;
  perform private.write_audit(p_clinic_id, 'invitation.created', 'clinic_invitations', v_id,
    jsonb_build_object('role_id', p_role_id));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- What a clinic sees. Works after the subscription has lapsed, which is when it matters most.
-- ---------------------------------------------------------------------------
create function public.get_clinic_plan(p_clinic_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (private.holds_permission(p_clinic_id, 'clinic.settings.manage') or private.holds_permission(p_clinic_id, 'staff.manage')) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('plan_id', p.id, 'name', p.name, 'price_minor', p.price_minor, 'billing_interval', p.billing_interval, 'limits', p.limits,
      'status', s.status, 'expires_at', s.expires_at, 'is_writable', private.clinic_is_writable(p_clinic_id),
      'staff', private.count_staff(p_clinic_id), 'doctors', private.count_doctors(p_clinic_id),
      'payments', coalesce((select jsonb_agg(jsonb_build_object('id', y.id, 'plan', y.name, 'amount_minor', y.amount_minor, 'method', y.method, 'reference', y.reference,
          'paid_until', y.paid_until, 'created_at', y.created_at, 'is_void', y.voided_at is not null) order by y.created_at desc)
        from (select b.*, q.name from public.subscription_payments b join public.subscription_plans q on q.id = b.plan_id
          where b.clinic_id = p_clinic_id order by b.created_at desc limit 24) y), '[]'::jsonb))
    from public.subscriptions s join public.subscription_plans p on p.id = s.plan_id
    where s.clinic_id = p_clinic_id and s.status <> 'cancelled');
end $$;

-- ---------------------------------------------------------------------------
-- What an administrator does
-- ---------------------------------------------------------------------------
create function private.require_platform_reader()
returns void language plpgsql stable security definer set search_path = ''
as $$ begin if not private.is_platform_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if; end $$;

-- p_plan_id null adds a plan. The interval of a plan never changes, and the trial cannot be withdrawn, because new clinics start with it.
create function public.platform_save_plan(p_plan_id uuid, p_name text, p_price_minor bigint, p_interval text, p_trial_days integer,
  p_max_doctors integer, p_max_staff integer, p_active boolean)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_plan public.subscription_plans; v_id uuid := p_plan_id; v_limits jsonb := jsonb_strip_nulls(jsonb_build_object('max_doctors', p_max_doctors, 'max_staff', p_max_staff));
begin
  perform private.require_platform_reader();
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'invalid name' using errcode = '22023'; end if;
  begin
    if p_plan_id is null then
      if p_interval not in ('month', 'year') or p_price_minor <= 0 then raise exception 'invalid plan' using errcode = '22023'; end if;
      insert into public.subscription_plans (key, name, price_minor, billing_interval, limits, active)
      values ('plan_' || replace(gen_random_uuid()::text, '-', ''), btrim(p_name), p_price_minor, p_interval, v_limits, p_active) returning id into v_id;
    else
      select * into v_plan from public.subscription_plans where id = p_plan_id for update;
      if not found then raise exception 'PLAN_NOT_FOUND' using errcode = 'P0001'; end if;
      if v_plan.billing_interval <> p_interval or (v_plan.billing_interval = 'trial' and (p_price_minor <> 0 or not p_active or p_trial_days is null))
        or (v_plan.billing_interval <> 'trial' and p_price_minor <= 0) then raise exception 'invalid plan' using errcode = '22023'; end if;
      update public.subscription_plans set name = btrim(p_name), price_minor = p_price_minor, limits = v_limits, active = p_active,
        trial_days = case when billing_interval = 'trial' then p_trial_days end where id = p_plan_id;
    end if;
  exception when unique_violation then raise exception 'NAME_TAKEN' using errcode = 'P0001'; end;
  perform private.write_audit(null, 'platform.plan_saved', 'subscription_plans', v_id,
    jsonb_build_object('old_price_minor', v_plan.price_minor, 'price_minor', p_price_minor, 'old_limits', v_plan.limits, 'limits', v_limits, 'active', p_active));
  return v_id;
end $$;

-- Puts a clinic on a plan until a date, and records what was paid. p_amount_minor is 0 when nothing was.
create function public.platform_set_plan(p_clinic_id uuid, p_plan_id uuid, p_expires_at timestamptz, p_payment_id uuid, p_amount_minor bigint,
  p_method text, p_reference text, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_sub public.subscriptions; v_paid public.subscription_payments;
begin
  perform private.require_platform_admin(p_reason);
  select * into v_sub from public.subscriptions where clinic_id = p_clinic_id and status <> 'cancelled' for update;
  if not found then raise exception 'SUBSCRIPTION_NOT_FOUND' using errcode = 'P0001'; end if;
  select * into v_paid from public.subscription_payments where id = p_payment_id;
  if found then
    if (v_paid.clinic_id, v_paid.plan_id, v_paid.amount_minor, v_paid.paid_until) is distinct from (p_clinic_id, p_plan_id, p_amount_minor, p_expires_at) then
      raise exception 'ALREADY_RECORDED' using errcode = 'P0001';
    end if;
    return;
  end if;
  if not exists (select 1 from public.subscription_plans where id = p_plan_id and active and billing_interval <> 'trial') then
    raise exception 'PLAN_NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_expires_at is null or p_expires_at <= now() then raise exception 'INVALID_DATE' using errcode = 'P0001'; end if;
  if p_amount_minor is null or p_amount_minor < 0 then raise exception 'invalid amount' using errcode = '22023'; end if;
  if p_amount_minor > 0 and p_method <> 'cash' and btrim(coalesce(p_reference, '')) = '' then raise exception 'REFERENCE_REQUIRED' using errcode = 'P0001'; end if;

  update public.subscriptions set plan_id = p_plan_id, status = 'active', expires_at = p_expires_at where id = v_sub.id;
  insert into public.subscription_events (clinic_id, subscription_id, event_type, old_status, new_status, actor_id, reason)
  values (p_clinic_id, v_sub.id, 'plan_set', v_sub.status, 'active', (select private.current_user_id()), btrim(p_reason));
  if p_amount_minor > 0 then
    insert into public.subscription_payments (id, clinic_id, subscription_id, plan_id, amount_minor, method, reference, paid_until, recorded_by)
    values (p_payment_id, p_clinic_id, v_sub.id, p_plan_id, p_amount_minor, p_method, btrim(coalesce(p_reference, '')), p_expires_at, (select private.current_user_id()));
  end if;
  perform private.write_audit(p_clinic_id, 'platform.plan_set', 'subscriptions', v_sub.id,
    jsonb_build_object('old_plan_id', v_sub.plan_id, 'plan_id', p_plan_id, 'expires_at', p_expires_at, 'amount_minor', p_amount_minor, 'reason', btrim(p_reason)));
end $$;

-- Leaves the end date alone. Whether the clinic keeps its time is a separate decision.
create function public.platform_void_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_clinic uuid;
begin
  perform private.require_platform_admin(p_reason);
  update public.subscription_payments set voided_at = now(), voided_by = (select private.current_user_id()), void_reason = btrim(p_reason)
  where id = p_payment_id and voided_at is null returning clinic_id into v_clinic;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.write_audit(v_clinic, 'platform.payment_voided', 'subscription_payments', p_payment_id, jsonb_build_object('reason', btrim(p_reason)));
end $$;

create function public.platform_list_payments(p_clinic_id uuid, p_limit integer, p_offset integer)
returns table (id uuid, clinic_id uuid, clinic text, plan text, amount_minor bigint, method text, reference text, paid_until timestamptz, created_at timestamptz,
  recorded_by text, void_reason text, total bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_platform_reader();
  return query select y.id, y.clinic_id, c.name, p.name, y.amount_minor, y.method, y.reference, y.paid_until, y.created_at, private.person_name(y.recorded_by), y.void_reason, count(*) over ()
  from public.subscription_payments y join public.clinics c on c.id = y.clinic_id join public.subscription_plans p on p.id = y.plan_id
  where p_clinic_id is null or y.clinic_id = p_clinic_id
  order by y.created_at desc, y.id limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('protect_subscription_payment', 'plan_limit', 'count_staff', 'count_doctors', 'enforce_plan_limits',
        'require_seat_for_invitation', 'require_platform_reader'))
      or (n.nspname = 'public' and p.proname in ('get_clinic_plan', 'platform_save_plan', 'platform_set_plan', 'platform_void_payment', 'platform_list_payments'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
