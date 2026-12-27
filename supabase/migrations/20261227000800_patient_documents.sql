-- Phase 2: private patient documents.
--
-- Upload order: insert the row, upload the file, then finish_document_upload.
-- Storage accepts a file only for a row that is waiting for it, so the path can
-- never point at another clinic, and an unfinished upload is never listed.

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  patient_id uuid not null,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  category text not null check (category in ('lab_report', 'imaging', 'referral', 'prescription', 'consent_form', 'other')),
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 4194304),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  storage_path text not null generated always as (clinic_id::text || '/' || patient_id::text || '/' || id::text) stored,
  uploaded_by uuid not null default auth.uid(),
  uploaded_at timestamptz,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (clinic_id, patient_id) references public.patients (clinic_id, id) on delete restrict
);
create index documents_patient_idx on public.documents (clinic_id, patient_id, created_at desc);
create unique index documents_path_idx on public.documents (storage_path);

alter table public.documents enable row level security;
revoke all on public.documents from public, anon, authenticated;
create trigger set_updated_at before update on public.documents
  for each row execute function private.set_updated_at();
create trigger prevent_clinic_change before update on public.documents
  for each row execute function private.prevent_clinic_change();
create trigger audit_insert after insert on public.documents
  for each row execute function private.audit_insert();
create trigger audit_update after update on public.documents
  for each row execute function private.audit_update();

grant select on public.documents to authenticated;
grant insert (id, clinic_id, patient_id, title, category, file_name, mime_type, size_bytes, checksum)
  on public.documents to authenticated;
grant update (title, category, archived) on public.documents to authenticated;
create policy documents_select on public.documents for select to authenticated
  using (uploaded_at is not null and clinic_id in (select private.clinics_with_permission('documents.read')));
create policy documents_insert on public.documents for insert to authenticated
  with check (clinic_id in (select private.clinics_with_permission('documents.create')));
create policy documents_update on public.documents for update to authenticated
  using (clinic_id in (select private.clinics_with_permission('documents.create')))
  with check (clinic_id in (select private.clinics_with_permission('documents.create')));

create function private.can_upload_document(p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.storage_path = p_path and d.uploaded_at is null
      and d.uploaded_by = (select private.current_user_id())
      and private.has_permission(d.clinic_id, 'documents.create')
  );
$$;

create function private.can_read_document(p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.storage_path = p_path and d.uploaded_at is not null
      and private.has_permission(d.clinic_id, 'documents.read')
  );
$$;

create function public.finish_document_upload(p_clinic_id uuid, p_document_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'documents.create');
  update public.documents d set uploaded_at = now()
  where d.clinic_id = p_clinic_id and d.id = p_document_id and d.uploaded_at is null
    and d.uploaded_by = (select private.current_user_id())
    and exists (select 1 from storage.objects o where o.bucket_id = 'patient-documents' and o.name = d.storage_path);
  if not found then raise exception 'DOCUMENT_NOT_FOUND' using errcode = 'P0001'; end if;
end $$;

-- Checks access, logs it, and returns where the file is. The app then signs a short-lived link.
create function public.open_document(p_clinic_id uuid, p_document_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_row public.documents;
begin
  perform private.require_permission(p_clinic_id, 'documents.read');
  select * into v_row from public.documents
  where clinic_id = p_clinic_id and id = p_document_id and uploaded_at is not null;
  if not found then raise exception 'DOCUMENT_NOT_FOUND' using errcode = 'P0001'; end if;
  perform private.record_access(p_clinic_id, v_row.patient_id, 'document', v_row.id);
  return v_row.storage_path;
end $$;

revoke execute on function
  private.can_upload_document(text), private.can_read_document(text),
  public.finish_document_upload(uuid, uuid), public.open_document(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  private.can_upload_document(text), private.can_read_document(text),
  public.finish_document_upload(uuid, uuid), public.open_document(uuid, uuid)
to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('patient-documents', 'patient-documents', false, 4194304,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- No update or delete policy: a stored file cannot be replaced or removed through the API.
create policy patient_documents_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'patient-documents' and (select private.can_upload_document(name)));
create policy patient_documents_select on storage.objects for select to authenticated
  using (bucket_id = 'patient-documents' and (select private.can_read_document(name)));
