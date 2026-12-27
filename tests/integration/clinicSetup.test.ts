import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, clinic: string, otherOwner: string, otherClinic: string;
let ownerMember: string, receptionMember: string, specialties: string[];

const saveDoctor = (actor: string, clinicId: string, member: string, active = true) =>
  t.as(actor, "select public.save_doctor_profile($1, $2, $3, ' 12345-P ', '', $4)", [clinicId, member, specialties[0], active]);
const setSpecialties = (actor: string, ids: string[], clinicId = clinic) =>
  t.as(actor, "select public.set_clinic_specialties($1, $2)", [clinicId, ids]);
const lapse = () => t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");

beforeEach(async () => {
  t = await TestDatabase.create();
  owner = await t.createUser("owner@example.test");
  otherOwner = await t.createUser("other@example.test");
  reception = await t.createUser("r@example.test");
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b");
  ownerMember = await t.memberId(clinic, owner);
  receptionMember = await t.addMember(owner, clinic, reception, "r@example.test", "receptionist");
  specialties = (await t.admin<{ id: string }>("select id from public.medical_specialties order by code")).map((row) => row.id);
});

describe("doctor profiles", () => {
  it("let an owner start and stop practising, with an audit trail", async () => {
    await saveDoctor(owner, clinic, ownerMember);
    expect(await t.as(owner, "select registration_number, qualifications, active from public.doctor_profiles")).toEqual([
      { registration_number: "12345-P", qualifications: null, active: true },
    ]);
    await saveDoctor(owner, clinic, ownerMember, false);
    expect(await t.as(owner, "select is_doctor from public.get_my_access($1)", [clinic])).toEqual([{ is_doctor: false }]);
    const actions = await t.as(owner, "select action from public.audit_logs where action like 'doctor_profiles.%' order by action");
    expect(actions).toEqual([{ action: "doctor_profiles.created" }, { action: "doctor_profiles.updated" }]);
  });

  it("do not give a receptionist any signing permission", async () => {
    await saveDoctor(owner, clinic, receptionMember);
    expect(await t.can(reception, clinic, "prescriptions.sign")).toBe(false);
  });

  it("reject other roles, other clinics, removed members, direct writes and lapsed clinics", async () => {
    await expect(saveDoctor(reception, clinic, receptionMember)).rejects.toThrow(/FORBIDDEN/);
    await expect(saveDoctor(otherOwner, clinic, ownerMember)).rejects.toThrow(/FORBIDDEN/);
    await expect(saveDoctor(otherOwner, otherClinic, ownerMember)).rejects.toThrow(/MEMBER_NOT_FOUND/);
    await expect(t.as(owner, "update public.doctor_profiles set active = false")).rejects.toThrow(/permission denied/);
    await t.as(owner, "select public.update_member($1, $2, $3, 'removed')", [clinic, receptionMember, await t.roleId("receptionist")]);
    await expect(saveDoctor(owner, clinic, receptionMember)).rejects.toThrow(/MEMBER_NOT_FOUND/);
    await lapse();
    await expect(saveDoctor(owner, clinic, ownerMember)).rejects.toThrow(/CLINIC_READ_ONLY/);
  });
});

describe("specialties", () => {
  it("replace the active set and keep earlier rows", async () => {
    const [a, b, c] = specialties as [string, string, string];
    const active = async () => (await t.as<{ id: string }>(owner, "select specialty_id as id from public.clinic_specialties where active")).map((row) => row.id).sort();
    await setSpecialties(owner, [a, b]);
    await setSpecialties(owner, [b, c]);
    expect(await active()).toEqual([b, c].sort());
    expect(await t.admin("select 1 from public.clinic_specialties")).toHaveLength(3);
    await setSpecialties(owner, [a]);
    expect(await active()).toEqual([a]);
  });

  it("reject other roles, other clinics, direct writes and lapsed clinics", async () => {
    await expect(setSpecialties(reception, [])).rejects.toThrow(/FORBIDDEN/);
    await expect(setSpecialties(otherOwner, [])).rejects.toThrow(/FORBIDDEN/);
    await expect(t.as(owner, "insert into public.clinic_specialties (clinic_id, specialty_id) values ($1, $2)", [clinic, specialties[0]])).rejects.toThrow(/permission denied/);
    await lapse();
    await expect(setSpecialties(owner, [])).rejects.toThrow(/CLINIC_READ_ONLY/);
  });
});

describe("locations", () => {
  const add = (actor: string) => t.as(actor, "insert into public.clinic_locations (clinic_id, name) values ($1, 'Branch') returning id", [clinic]);

  it("can be added and closed by a settings manager, with an audit trail", async () => {
    const [location] = await add(owner);
    expect(await t.as(owner, "update public.clinic_locations set active = false where id = $1 returning id", [location!.id])).toHaveLength(1);
    const rows = await t.as(owner, "select action from public.audit_logs where resource_id = $1 order by action", [location!.id]);
    expect(rows).toEqual([{ action: "clinic_locations.created" }, { action: "clinic_locations.updated" }]);
  });

  it("are read-only for others and for lapsed clinics", async () => {
    await expect(add(reception)).rejects.toThrow(/row-level security/);
    expect(await t.as(reception, "select name from public.clinic_locations")).toEqual([{ name: "Main clinic" }]);
    await lapse();
    await expect(add(owner)).rejects.toThrow(/row-level security/);
  });
});
