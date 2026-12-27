-- Phase 1: doctor profiles, locations and specialties.

-- Direct updates to doctor profiles relied on staff.manage alone, which keeps
-- working after a subscription lapses. Specialties need to be replaced as a set.
-- Both now go through functions.
drop policy doctor_profiles_update on public.doctor_profiles;
revoke update (specialty_id, registration_number, qualifications, is_public, active)
  on public.doctor_profiles from authenticated;
drop policy clinic_specialties_insert on public.clinic_specialties;
drop policy clinic_specialties_update on public.clinic_specialties;
revoke insert (clinic_id, specialty_id, active) on public.clinic_specialties from authenticated;
revoke update (active) on public.clinic_specialties from authenticated;

create function private.audit_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.write_audit(new.clinic_id, tg_table_name || '.created', tg_table_name, new.id);
  return null;
end $$;
create trigger audit_insert after insert on public.clinic_locations
  for each row execute function private.audit_insert();
create trigger audit_insert after insert on public.doctor_profiles
  for each row execute function private.audit_insert();

-- Works for the caller too: an owner may start practising later. The profile
-- alone grants nothing; signing also needs the signing permission.
create function public.save_doctor_profile(
  p_clinic_id uuid, p_member_id uuid, p_specialty_id uuid,
  p_registration_number text, p_qualifications text, p_active boolean
) returns void language plpgsql security definer set search_path = ''
as $$
declare v_user uuid;
begin
  perform private.require_permission(p_clinic_id, 'staff.manage');
  if not private.clinic_is_writable(p_clinic_id) then
    raise exception 'CLINIC_READ_ONLY' using errcode = 'P0001';
  end if;
  select user_id into v_user from public.clinic_members
  where clinic_id = p_clinic_id and id = p_member_id and status <> 'removed';
  if v_user is null then raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0001'; end if;

  insert into public.doctor_profiles as d
    (clinic_id, user_id, specialty_id, registration_number, qualifications, active)
  values (p_clinic_id, v_user, p_specialty_id, nullif(btrim(p_registration_number), ''),
          nullif(btrim(p_qualifications), ''), p_active)
  on conflict (clinic_id, user_id) do update set
    specialty_id = excluded.specialty_id, registration_number = excluded.registration_number,
    qualifications = excluded.qualifications, active = excluded.active;
end $$;

-- Makes the given specialties the clinic's active set. Others are kept but
-- deactivated, because later records will refer to them.
create function public.set_clinic_specialties(p_clinic_id uuid, p_specialty_ids uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_permission(p_clinic_id, 'clinic.settings.manage');
  update public.clinic_specialties set active = false
  where clinic_id = p_clinic_id and active and not (specialty_id = any (p_specialty_ids));
  insert into public.clinic_specialties as c (clinic_id, specialty_id)
  select p_clinic_id, s.id from public.medical_specialties s
  where s.id = any (p_specialty_ids) and s.active
  on conflict (clinic_id, specialty_id) do update set active = true where not c.active;
  perform private.write_audit(p_clinic_id, 'clinic.specialties_changed', 'clinics', p_clinic_id);
end $$;
drop trigger audit_update on public.clinic_specialties;

revoke execute on function
  public.save_doctor_profile(uuid, uuid, uuid, text, text, boolean),
  public.set_clinic_specialties(uuid, uuid[])
from public, anon, authenticated;
grant execute on function
  public.save_doctor_profile(uuid, uuid, uuid, text, text, boolean),
  public.set_clinic_specialties(uuid, uuid[])
to authenticated;
