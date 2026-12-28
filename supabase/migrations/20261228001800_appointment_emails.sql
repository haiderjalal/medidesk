-- Phase 6, part 3: appointment emails.
--
-- Changes to an appointment put a message in this outbox, in the same
-- transaction. The server sends it afterwards. A message says only which clinic
-- and when, and is checked again just before it goes out, so a late retry can
-- never announce a time that has changed.

alter table public.clinics add column send_emails boolean not null default false;
alter table public.patients add column wants_emails boolean not null default true;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  appointment_id uuid not null,
  kind text not null check (kind in ('confirmed', 'moved', 'cancelled', 'reminder')),
  -- The time the message announces.
  starts_at timestamptz not null,
  -- The change that caused it. Null for a reminder.
  history_id uuid unique references public.appointment_status_history (id) on delete restrict,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  failed_at timestamptz,
  error_code text check (char_length(error_code) <= 60),
  created_at timestamptz not null default now(),
  check ((kind = 'reminder') = (history_id is null)),
  check (sent_at is null or failed_at is null),
  foreign key (clinic_id, appointment_id) references public.appointments (clinic_id, id) on delete restrict
);
create index notifications_appointment_idx on public.notifications (clinic_id, appointment_id);
create index notifications_created_idx on public.notifications (clinic_id, created_at desc);
create index notifications_due_idx on public.notifications (next_attempt_at) where sent_at is null and failed_at is null;
create unique index notifications_reminder_idx on public.notifications (appointment_id, starts_at) where kind = 'reminder';

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated
  using (clinic_id in (select private.clinics_with_permission('appointments.read')));
create trigger prevent_clinic_change before update on public.notifications
  for each row execute function private.prevent_clinic_change();

create function private.can_email(p_clinic_id uuid, p_patient_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.clinic_is_writable(p_clinic_id) and exists (
    select 1 from public.clinics c join public.patients p on p.clinic_id = c.id
    where c.id = p_clinic_id and c.send_emails and p.id = p_patient_id and p.status = 'active' and p.wants_emails and p.email is not null
  );
$$;

create function private.queue_appointment_email()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_row public.appointments; v_kind text;
begin
  v_kind := case
    when new.new_status = 'confirmed' and new.old_status = 'confirmed' then 'moved'
    when new.new_status = 'confirmed' then 'confirmed'
    when new.new_status = 'cancelled' and new.old_status in ('pending', 'confirmed') then 'cancelled'
  end;
  if v_kind is null or new.new_starts_at <= now() then return null; end if;
  select * into v_row from public.appointments where clinic_id = new.clinic_id and id = new.appointment_id;
  if not private.can_email(new.clinic_id, v_row.patient_id) then return null; end if;
  -- A series is booked in one go. One message is enough; each visit still gets its reminder.
  if v_kind = 'confirmed' and v_row.recurrence_group_id is not null and exists (
    select 1 from public.notifications n join public.appointments a on a.clinic_id = n.clinic_id and a.id = n.appointment_id
    where n.clinic_id = new.clinic_id and n.kind = 'confirmed' and a.recurrence_group_id = v_row.recurrence_group_id
  ) then return null; end if;
  insert into public.notifications (clinic_id, appointment_id, kind, starts_at, history_id)
  values (new.clinic_id, new.appointment_id, v_kind, new.new_starts_at, new.id);
  return null;
end $$;
create trigger queue_appointment_email after insert on public.appointment_status_history
  for each row execute function private.queue_appointment_email();

-- ---------------------------------------------------------------------------
-- The server's part
-- ---------------------------------------------------------------------------
-- Tomorrow's appointments, once each. Someone who was written to today already knows.
create function public.queue_appointment_reminders()
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_count integer;
begin
  insert into public.notifications (clinic_id, appointment_id, kind, starts_at)
  select a.clinic_id, a.id, 'reminder', a.starts_at
  from public.appointments a join public.clinics c on c.id = a.clinic_id
  where a.status = 'confirmed' and c.send_emails and a.starts_at > now() and a.starts_at < now() + interval '3 days'
    and (a.starts_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date + 1
    and private.can_email(a.clinic_id, a.patient_id)
    and not exists (select 1 from public.notifications n where n.clinic_id = a.clinic_id and n.appointment_id = a.id
      and n.starts_at = a.starts_at and n.created_at > now() - interval '20 hours')
  on conflict (appointment_id, starts_at) where kind = 'reminder' do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Hands out messages that are due. Two servers never get the same one, and a server that stops
-- halfway gives its messages back after 10 minutes.
create function public.claim_notifications(p_limit integer)
returns table (id uuid, kind text, starts_at timestamptz, timezone text, email text, clinic_name text, clinic_email text, clinic_slug text, has_portal boolean)
language plpgsql security definer set search_path = ''
as $$
begin
  -- Drop what is no longer true or wanted.
  update public.notifications n set failed_at = now(), error_code = 'outdated'
  from public.appointments a
  where n.sent_at is null and n.failed_at is null and n.next_attempt_at <= now()
    and a.clinic_id = n.clinic_id and a.id = n.appointment_id
    and (n.starts_at <= now() or a.starts_at <> n.starts_at or a.status <> (case n.kind when 'cancelled' then 'cancelled' else 'confirmed' end)
      or not private.can_email(a.clinic_id, a.patient_id));
  return query
  with due as (
    select n.id from public.notifications n
    where n.sent_at is null and n.failed_at is null and n.next_attempt_at <= now()
    order by n.starts_at, n.id limit least(greatest(p_limit, 1), 100) for update skip locked
  ), claimed as (
    update public.notifications n set attempts = n.attempts + 1, next_attempt_at = now() + interval '10 minutes'
    from due where n.id = due.id returning n.*
  )
  select n.id, n.kind, n.starts_at, c.timezone, p.email, c.name, c.email, case when c.is_public then c.slug end,
    exists (select 1 from public.patient_portal_accounts x where x.clinic_id = a.clinic_id and x.patient_id = a.patient_id and x.status = 'active')
  from claimed n
  join public.appointments a on a.clinic_id = n.clinic_id and a.id = n.appointment_id
  join public.patients p on p.clinic_id = a.clinic_id and p.id = a.patient_id
  join public.clinics c on c.id = n.clinic_id;
end $$;

-- p_error_code is null when the message was sent. Gives up after 5 attempts, or at once when trying again cannot help.
create function public.finish_notification(p_id uuid, p_error_code text, p_can_retry boolean)
returns void language sql security definer set search_path = ''
as $$
  update public.notifications n set
    sent_at = case when p_error_code is null then now() end,
    error_code = left(p_error_code, 60),
    failed_at = case when p_error_code is not null and (not p_can_retry or n.attempts >= 5) then now() end,
    next_attempt_at = now() + make_interval(mins => 5 * n.attempts * n.attempts)
  where n.id = p_id and n.sent_at is null and n.failed_at is null;
$$;

-- ---------------------------------------------------------------------------
-- Choices
-- ---------------------------------------------------------------------------
create function public.set_clinic_emails(p_clinic_id uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'clinic.settings.manage');
  if not private.clinic_is_writable(p_clinic_id) then raise exception 'CLINIC_READ_ONLY' using errcode = 'P0001'; end if;
  update public.clinics set send_emails = p_enabled where id = p_clinic_id and send_emails <> p_enabled;
  if found then perform private.write_audit(p_clinic_id, 'clinic.emails_changed', 'clinics', p_clinic_id, jsonb_build_object('enabled', p_enabled)); end if;
end $$;

create function public.set_patient_emails(p_clinic_id uuid, p_patient_id uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'patients.update');
  update public.patients set wants_emails = p_enabled where clinic_id = p_clinic_id and id = p_patient_id;
  if not found then raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001'; end if;
end $$;

create function public.get_my_emails(p_account_id uuid)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  return (select p.wants_emails from public.patients p where p.clinic_id = v_account.clinic_id and p.id = v_account.patient_id);
end $$;

create function public.set_my_emails(p_account_id uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  update public.patients set wants_emails = p_enabled where clinic_id = v_account.clinic_id and id = v_account.patient_id;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('can_email', 'queue_appointment_email'))
      or (n.nspname = 'public' and p.proname in ('queue_appointment_reminders', 'claim_notifications', 'finish_notification',
        'set_clinic_emails', 'set_patient_emails', 'get_my_emails', 'set_my_emails'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text ~ '^(public\.)?(queue_appointment_reminders|claim_notifications|finish_notification)' then
      execute format('grant execute on function %s to service_role', f);
    elsif f::text !~ '^private\.' then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;
