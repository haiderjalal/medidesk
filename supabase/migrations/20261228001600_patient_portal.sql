-- Phase 6, part 1: patient portal access and shared records.
--
-- Portal users are not clinic members and hold no permissions. Every portal
-- function starts from the caller's own link to one patient, and returns only
-- what staff have shared. The three tables have Row Level Security, no policies
-- and no grants, so the Data API returns nothing.

-- Proves that a shared record and the patient it is shared with belong together.
alter table public.prescriptions add constraint prescriptions_patient_key unique (clinic_id, patient_id, id);
alter table public.documents add constraint documents_patient_key unique (clinic_id, patient_id, id);

create table public.portal_invitations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  relationship text not null check (relationship in ('self', 'guardian')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  -- Someone holding a forwarded link must not be able to keep guessing.
  failed_attempts integer not null default 0,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index portal_invitations_patient_idx on public.portal_invitations (clinic_id, patient_id);

create table public.patient_portal_accounts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete restrict,
  relationship text not null check (relationship in ('self', 'guardian')),
  status text not null default 'active' check (status in ('active', 'removed')),
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, patient_id, user_id),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index patient_portal_accounts_user_idx on public.patient_portal_accounts (user_id);

-- Stopping a share keeps the row, so it stays known what a patient could see and when.
create table public.portal_shares (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  consultation_id uuid,
  prescription_id uuid,
  document_id uuid,
  record_id uuid not null generated always as (coalesce(consultation_id, prescription_id, document_id)) stored,
  shared_by uuid not null default auth.uid(),
  shared_at timestamptz not null default now(),
  stopped_by uuid,
  stopped_at timestamptz,
  check (num_nonnulls(consultation_id, prescription_id, document_id) = 1),
  check ((stopped_by is null) = (stopped_at is null)),
  foreign key (clinic_id, patient_id, consultation_id) references public.consultations (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, patient_id, prescription_id) references public.prescriptions (clinic_id, patient_id, id) on delete restrict,
  foreign key (clinic_id, patient_id, document_id) references public.documents (clinic_id, patient_id, id) on delete restrict
);
create unique index portal_shares_active_idx on public.portal_shares (record_id) where stopped_at is null;
create index portal_shares_consultation_idx on public.portal_shares (clinic_id, patient_id, consultation_id);
create index portal_shares_prescription_idx on public.portal_shares (clinic_id, patient_id, prescription_id);
create index portal_shares_document_idx on public.portal_shares (clinic_id, patient_id, document_id);

do $$
declare t text;
begin
  foreach t in array array['portal_invitations', 'patient_portal_accounts', 'portal_shares'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('create trigger prevent_clinic_change before update on public.%I for each row execute function private.prevent_clinic_change()', t);
  end loop;
end $$;
create trigger set_updated_at before update on public.patient_portal_accounts for each row execute function private.set_updated_at();

-- Tells a patient's own views apart from those of staff.
alter table public.data_access_logs add column via_portal boolean not null default false;

-- ---------------------------------------------------------------------------
-- Staff: inviting and removing
-- ---------------------------------------------------------------------------
create function public.create_portal_invitation(p_clinic_id uuid, p_patient_id uuid, p_relationship text, p_token_hash text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_patient public.patients;
begin
  perform private.require_permission(p_clinic_id, 'patients.update');
  select * into v_patient from public.patients where clinic_id = p_clinic_id and id = p_patient_id for share;
  if not found then raise exception 'PATIENT_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_patient.status <> 'active' then raise exception 'PATIENT_NOT_ACTIVE' using errcode = 'P0001'; end if;
  -- Without either there is nothing to check the person against.
  if v_patient.phone_e164 is null and (v_patient.date_of_birth is null or v_patient.dob_is_estimated) then
    raise exception 'PORTAL_NOTHING_TO_CHECK' using errcode = 'P0001';
  end if;
  update public.portal_invitations set revoked_at = now()
  where clinic_id = p_clinic_id and patient_id = p_patient_id and accepted_at is null and revoked_at is null;
  insert into public.portal_invitations (clinic_id, patient_id, relationship, token_hash, expires_at)
  values (p_clinic_id, p_patient_id, p_relationship, p_token_hash, now() + interval '7 days') returning id into v_id;
  perform private.write_audit(p_clinic_id, 'portal.invited', 'patients', p_patient_id);
  return v_id;
end $$;

-- Taking access away works even when the clinic is read-only.
create function private.require_portal_manager(p_clinic_id uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.holds_permission(p_clinic_id, 'patients.update') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
end $$;

create function public.revoke_portal_invitation(p_clinic_id uuid, p_invitation_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_patient uuid;
begin
  perform private.require_portal_manager(p_clinic_id);
  update public.portal_invitations set revoked_at = now()
  where clinic_id = p_clinic_id and id = p_invitation_id and accepted_at is null and revoked_at is null returning patient_id into v_patient;
  if found then perform private.write_audit(p_clinic_id, 'portal.invitation_revoked', 'patients', v_patient); end if;
end $$;

create function public.remove_portal_account(p_clinic_id uuid, p_account_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_patient uuid;
begin
  perform private.require_portal_manager(p_clinic_id);
  update public.patient_portal_accounts set status = 'removed'
  where clinic_id = p_clinic_id and id = p_account_id and status = 'active' returning patient_id into v_patient;
  if found then perform private.write_audit(p_clinic_id, 'portal.access_removed', 'patients', v_patient); end if;
end $$;

create function public.get_portal_access(p_clinic_id uuid, p_patient_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'patients.read');
  return jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', private.person_name(a.user_id), 'email', p.email,
        'relationship', a.relationship, 'verified_at', a.verified_at) order by a.verified_at)
      from public.patient_portal_accounts a join public.profiles p on p.id = a.user_id
      where a.clinic_id = p_clinic_id and a.patient_id = p_patient_id and a.status = 'active'), '[]'::jsonb),
    'invitation', (select jsonb_build_object('id', i.id, 'relationship', i.relationship, 'expires_at', i.expires_at)
      from public.portal_invitations i
      where i.clinic_id = p_clinic_id and i.patient_id = p_patient_id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
      order by i.created_at desc limit 1));
end $$;

-- ---------------------------------------------------------------------------
-- Staff: sharing. Whoever may read a record may share it.
-- ---------------------------------------------------------------------------
create function private.share_permission(p_kind text)
returns text language sql immutable set search_path = ''
as $$ select case p_kind when 'consultation' then 'consultations.read' when 'prescription' then 'prescriptions.read' when 'document' then 'documents.read' end; $$;

create function public.set_portal_share(p_clinic_id uuid, p_kind text, p_record_id uuid, p_shared boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_patient uuid;
begin
  if private.share_permission(p_kind) is null then raise exception 'invalid kind' using errcode = '22023'; end if;
  perform private.require_permission(p_clinic_id, private.share_permission(p_kind));
  if not p_shared then
    update public.portal_shares set stopped_at = now(), stopped_by = (select private.current_user_id())
    where clinic_id = p_clinic_id and stopped_at is null
      and p_record_id = case p_kind when 'consultation' then consultation_id when 'prescription' then prescription_id else document_id end
    returning patient_id into v_patient;
    if found then
      perform private.write_audit(p_clinic_id, 'portal.share_stopped', p_kind || 's', p_record_id, jsonb_build_object('patient_id', v_patient));
    end if;
    return;
  end if;

  if not private.clinic_is_writable(p_clinic_id) then raise exception 'CLINIC_READ_ONLY' using errcode = 'P0001'; end if;
  if p_kind = 'consultation' then
    select patient_id into v_patient from public.consultations where clinic_id = p_clinic_id and id = p_record_id and status = 'completed';
  elsif p_kind = 'prescription' then
    select patient_id into v_patient from public.prescriptions where clinic_id = p_clinic_id and id = p_record_id and status = 'signed';
  else
    select patient_id into v_patient from public.documents where clinic_id = p_clinic_id and id = p_record_id and uploaded_at is not null and not archived;
  end if;
  if v_patient is null then raise exception 'CANNOT_SHARE' using errcode = 'P0001'; end if;
  insert into public.portal_shares (clinic_id, patient_id, consultation_id, prescription_id, document_id)
  values (p_clinic_id, v_patient, case p_kind when 'consultation' then p_record_id end, case p_kind when 'prescription' then p_record_id end,
    case p_kind when 'document' then p_record_id end)
  on conflict (record_id) where stopped_at is null do nothing;
  if found then
    perform private.write_audit(p_clinic_id, 'portal.shared', p_kind || 's', p_record_id, jsonb_build_object('patient_id', v_patient));
  end if;
end $$;

-- Which of a patient's records of one kind are shared now.
create function public.list_shared_records(p_clinic_id uuid, p_patient_id uuid, p_kind text)
returns setof uuid language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.share_permission(p_kind) is null then raise exception 'invalid kind' using errcode = '22023'; end if;
  perform private.require_permission(p_clinic_id, private.share_permission(p_kind));
  return query select s.record_id from public.portal_shares s
  where s.clinic_id = p_clinic_id and s.patient_id = p_patient_id and s.stopped_at is null
    and s.record_id = case p_kind when 'consultation' then s.consultation_id when 'prescription' then s.prescription_id else s.document_id end;
end $$;

-- ---------------------------------------------------------------------------
-- Patients: accepting an invitation
-- ---------------------------------------------------------------------------
create function private.find_portal_invitation(p_token text)
returns public.portal_invitations language sql stable security definer set search_path = ''
as $$
  select i from public.portal_invitations i
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and private.confirmed_email() is not null
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now();
$$;

-- Never names the patient: whoever holds the link has not proved anything yet.
create function public.get_portal_invitation(p_token text)
returns table (clinic_name text, can_use_birth_date boolean, can_use_phone boolean)
language sql stable security definer set search_path = ''
as $$
  select c.name, p.date_of_birth is not null and not p.dob_is_estimated, p.phone_e164 is not null
  from private.find_portal_invitation(p_token) i
  join public.clinics c on c.id = i.clinic_id
  join public.patients p on p.clinic_id = i.clinic_id and p.id = i.patient_id;
$$;

-- Returns null when the details do not match. An exception would undo the count of failed attempts.
create function public.accept_portal_invitation(p_token text, p_date_of_birth date, p_phone_e164 text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select private.current_user_id()); v_invite public.portal_invitations; v_patient public.patients; v_account uuid;
begin
  select * into v_invite from private.find_portal_invitation(p_token);
  if v_invite.id is null then raise exception 'PORTAL_INVITATION_INVALID' using errcode = 'P0001'; end if;
  select * into v_invite from public.portal_invitations where id = v_invite.id and accepted_at is null and revoked_at is null for update;
  if not found then raise exception 'PORTAL_INVITATION_INVALID' using errcode = 'P0001'; end if;
  -- Staff could otherwise use a patient's link to open records their role hides.
  if exists (select 1 from public.clinic_members m where m.clinic_id = v_invite.clinic_id and m.user_id = v_user and m.status = 'active') then
    raise exception 'PORTAL_STAFF_ACCOUNT' using errcode = 'P0001';
  end if;
  select * into v_patient from public.patients where clinic_id = v_invite.clinic_id and id = v_invite.patient_id;
  if v_patient.status <> 'active' then raise exception 'PORTAL_INVITATION_INVALID' using errcode = 'P0001'; end if;

  if not (coalesce(p_date_of_birth = v_patient.date_of_birth and not v_patient.dob_is_estimated, false)
      or coalesce(p_phone_e164 = v_patient.phone_e164, false)) then
    update public.portal_invitations set failed_attempts = failed_attempts + 1,
      revoked_at = case when failed_attempts + 1 >= 5 then now() end
    where id = v_invite.id;
    if v_invite.failed_attempts + 1 >= 5 then
      perform private.write_audit(v_invite.clinic_id, 'portal.invitation_locked', 'patients', v_patient.id);
    end if;
    return null;
  end if;

  update public.portal_invitations set accepted_at = now() where id = v_invite.id;
  insert into public.patient_portal_accounts (clinic_id, patient_id, user_id, relationship)
  values (v_invite.clinic_id, v_patient.id, v_user, v_invite.relationship)
  on conflict (clinic_id, patient_id, user_id) do update
    set status = 'active', relationship = excluded.relationship, verified_at = now()
  returning id into v_account;
  perform private.write_audit(v_invite.clinic_id, 'portal.joined', 'patients', v_patient.id);
  return v_account;
end $$;

-- ---------------------------------------------------------------------------
-- Patients: reading
-- ---------------------------------------------------------------------------
create function private.require_portal(p_account_id uuid)
returns public.patient_portal_accounts language plpgsql stable security definer set search_path = ''
as $$
declare v_row public.patient_portal_accounts;
begin
  select * into v_row from public.patient_portal_accounts
  where id = p_account_id and user_id = (select private.current_user_id()) and status = 'active';
  if not found then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return v_row;
end $$;

-- The active share of one record, if it is this patient's.
create function private.is_shared(p_account public.patient_portal_accounts, p_kind text, p_record_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.portal_shares s
    where s.record_id = p_record_id and s.stopped_at is null and s.clinic_id = p_account.clinic_id and s.patient_id = p_account.patient_id
      and p_record_id = case p_kind when 'consultation' then s.consultation_id when 'prescription' then s.prescription_id when 'document' then s.document_id end
  );
$$;

create function private.record_portal_view(p_account public.patient_portal_accounts, p_type text, p_resource_id uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.data_access_logs (clinic_id, patient_id, actor_id, resource_type, resource_id, via_portal)
  select p_account.clinic_id, p_account.patient_id, p_account.user_id, p_type, p_resource_id, true
  where not exists (
    select 1 from public.data_access_logs l
    where l.clinic_id = p_account.clinic_id and l.patient_id = p_account.patient_id and l.actor_id = p_account.user_id and l.via_portal
      and l.resource_type = p_type and l.resource_id = p_resource_id and l.created_at > now() - interval '5 minutes');
$$;

create function public.list_my_portals()
returns table (account_id uuid, clinic_name text, patient_name text, relationship text)
language sql stable security definer set search_path = ''
as $$
  select a.id, c.name, p.full_name, a.relationship
  from public.patient_portal_accounts a
  join public.clinics c on c.id = a.clinic_id
  join public.patients p on p.clinic_id = a.clinic_id and p.id = a.patient_id
  where a.user_id = (select private.current_user_id()) and a.status = 'active'
  order by p.full_name, c.name, a.id;
$$;

create function public.get_my_portal(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  return (
    select jsonb_build_object('id', v_account.id, 'relationship', v_account.relationship,
      'clinic', jsonb_build_object('name', c.name, 'slug', c.slug, 'phone', c.phone, 'email', c.email,
        'address', concat_ws(', ', nullif(c.address, ''), nullif(c.city, '')), 'timezone', c.timezone),
      'patient', jsonb_build_object('full_name', p.full_name, 'patient_number', p.patient_number, 'gender', p.gender,
        'date_of_birth', p.date_of_birth, 'dob_is_estimated', p.dob_is_estimated, 'phone_e164', p.phone_e164, 'email', p.email,
        'address', p.address, 'city', p.city))
    from public.clinics c join public.patients p on p.clinic_id = c.id
    where c.id = v_account.clinic_id and p.id = v_account.patient_id);
end $$;

-- Leaves out the note, which reception writes for colleagues.
create function public.list_my_appointments(p_account_id uuid, p_upcoming boolean, p_limit integer, p_offset integer)
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, status text, doctor_name text, service_name text, total bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  return query
  select a.id, a.starts_at, a.ends_at, a.status, private.person_name(a.doctor_id), s.name, count(*) over ()
  from public.appointments a join public.services s on s.clinic_id = a.clinic_id and s.id = a.service_id
  where a.clinic_id = v_account.clinic_id and a.patient_id = v_account.patient_id
    and p_upcoming = (a.ends_at > now() and a.status in ('pending', 'confirmed', 'checked_in', 'in_progress'))
  order by case when p_upcoming then a.starts_at end, a.starts_at desc, a.id
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end $$;

create function public.list_my_records(p_account_id uuid)
returns table (kind text, id uuid, title text, detail text, happened_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  return query
  select x.kind, x.id, x.title, x.detail, x.happened_at from (
    select 'consultation' as kind, c.id, 'Visit'::text as title, private.person_name(c.doctor_id) as detail, c.started_at as happened_at
    from public.portal_shares s join public.consultations c on c.clinic_id = s.clinic_id and c.id = s.consultation_id
    where s.clinic_id = v_account.clinic_id and s.patient_id = v_account.patient_id and s.stopped_at is null
    union all
    select 'prescription', p.id, p.number, (p.issued -> 'doctor' ->> 'name') || case when p.status = 'voided' then ' (void)' else '' end, p.signed_at
    from public.portal_shares s join public.prescriptions p on p.clinic_id = s.clinic_id and p.id = s.prescription_id
    where s.clinic_id = v_account.clinic_id and s.patient_id = v_account.patient_id and s.stopped_at is null
    union all
    select 'document', d.id, d.title, d.category, d.created_at
    from public.portal_shares s join public.documents d on d.clinic_id = s.clinic_id and d.id = s.document_id
    where s.clinic_id = v_account.clinic_id and s.patient_id = v_account.patient_id and s.stopped_at is null and not d.archived
  ) x order by x.happened_at desc, x.id limit 500;
end $$;

-- The latest signed version, so a correction reaches the patient too.
create function public.open_my_consultation(p_account_id uuid, p_consultation_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  if not private.is_shared(v_account, 'consultation', p_consultation_id) then return null; end if;
  perform private.record_portal_view(v_account, 'consultation', p_consultation_id);
  return (
    select jsonb_build_object('id', c.id, 'started_at', c.started_at, 'doctor_name', v.author_name, 'version', v.version,
      'signed_at', v.created_at, 'content', v.content)
    from public.consultations c join public.clinical_note_versions v on v.clinic_id = c.clinic_id and v.consultation_id = c.id
    where c.clinic_id = v_account.clinic_id and c.id = p_consultation_id order by v.version desc limit 1);
end $$;

-- Leaves out the allergy warnings and the doctor's reason, which are not printed either.
create function public.open_my_prescription(p_account_id uuid, p_prescription_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id);
begin
  if not private.is_shared(v_account, 'prescription', p_prescription_id) then return null; end if;
  perform private.record_portal_view(v_account, 'prescription', p_prescription_id);
  return (
    select jsonb_build_object('id', p.id, 'status', p.status, 'number', p.number, 'advice', p.advice, 'signed_at', p.signed_at,
      'issued', p.issued - 'warnings' - 'allergy_reason', 'items', private.prescription_items_json(p.clinic_id, p.id))
    from public.prescriptions p where p.clinic_id = v_account.clinic_id and p.id = p_prescription_id);
end $$;

create function public.open_my_document(p_account_id uuid, p_document_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_account public.patient_portal_accounts := private.require_portal(p_account_id); v_path text;
begin
  select d.storage_path into v_path from public.documents d
  where d.clinic_id = v_account.clinic_id and d.id = p_document_id and d.uploaded_at is not null and not d.archived
    and private.is_shared(v_account, 'document', d.id);
  if not found then raise exception 'DOCUMENT_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.record_portal_view(v_account, 'document', p_document_id);
  return v_path;
end $$;

-- Storage asks this before signing a link.
create or replace function private.can_read_document(p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.storage_path = p_path and d.uploaded_at is not null
      and (private.has_permission(d.clinic_id, 'documents.read') or (not d.archived and exists (
        select 1 from public.portal_shares s
        join public.patient_portal_accounts a on a.clinic_id = s.clinic_id and a.patient_id = s.patient_id
        where s.clinic_id = d.clinic_id and s.patient_id = d.patient_id and s.document_id = d.id and s.stopped_at is null
          and a.status = 'active' and a.user_id = (select private.current_user_id()))))
  );
$$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('require_portal_manager', 'share_permission', 'find_portal_invitation', 'require_portal',
        'is_shared', 'record_portal_view'))
      or (n.nspname = 'public' and p.proname in ('create_portal_invitation', 'revoke_portal_invitation', 'remove_portal_account', 'get_portal_access',
        'set_portal_share', 'list_shared_records', 'get_portal_invitation', 'accept_portal_invitation', 'list_my_portals', 'get_my_portal',
        'list_my_appointments', 'list_my_records', 'open_my_consultation', 'open_my_prescription', 'open_my_document'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    if f::text !~ '^private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
