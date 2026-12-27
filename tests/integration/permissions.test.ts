import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, clinic: string;

const setMember = (actor: string, member: string, role: string, status = "active") =>
  t.as(actor, "select public.update_member($1, $2, $3, $4)", [clinic, member, role, status]);

const staff = async (email: string, role: string) => {
  const user = await t.createUser(email);
  return { user, member: await t.addMember(owner, clinic, user, email, role) };
};

beforeEach(async () => {
  t = await TestDatabase.create();
  owner = await t.createUser("owner@example.test");
  clinic = await t.createClinic(owner, "my-clinic");
});

describe("roles and permissions", () => {
  it("separate doctors, receptionists and billing staff", async () => {
    const doctor = (await staff("d@example.test", "doctor")).user;
    const reception = (await staff("r@example.test", "receptionist")).user;
    const billing = (await staff("b@example.test", "billing_staff")).user;
    const check = async (key: string) => [await t.can(doctor, clinic, key), await t.can(reception, clinic, key), await t.can(billing, clinic, key)];
    expect(await check("consultations.read")).toEqual([true, false, false]);
    expect(await check("prescriptions.sign")).toEqual([true, false, false]);
    expect(await check("patients.create")).toEqual([true, true, false]);
    expect(await check("payments.record")).toEqual([false, true, true]);
    expect(await check("staff.manage")).toEqual([false, false, false]);
    expect(await t.as(reception, "select user_id from public.clinic_members")).toEqual([{ user_id: reception }]);
  });

  it("apply grants and denials immediately, and suspension at once", async () => {
    const { user, member } = await staff("r@example.test", "receptionist");
    const set = (key: string, effect: string | null) => t.as(owner, "select public.set_member_permission($1, $2, $3, $4)", [clinic, member, key, effect]);
    await set("reports.read", "grant");
    await set("patients.read", "deny");
    expect(await t.can(user, clinic, "reports.read")).toBe(true);
    expect(await t.can(user, clinic, "patients.read")).toBe(false);
    await set("patients.read", null);
    expect(await t.can(user, clinic, "patients.read")).toBe(true);
    await setMember(owner, member, await t.roleId("receptionist"), "suspended");
    expect(await t.can(user, clinic, "patients.read")).toBe(false);
    expect(await t.as(user, "select id from public.clinics")).toEqual([]);
  });

  it("stop a staff manager from escalating", async () => {
    const manager = await staff("m@example.test", "receptionist");
    const other = await staff("o@example.test", "receptionist");
    await t.as(owner, "select public.set_member_permission($1, $2, 'staff.manage', 'grant')", [clinic, manager.member]);
    const doctor = await t.roleId("doctor");
    const ownerMember = await t.memberId(clinic, owner);
    await expect(setMember(manager.user, manager.member, await t.roleId("clinic_owner"))).rejects.toThrow(/CANNOT_CHANGE_SELF/);
    await expect(setMember(manager.user, other.member, await t.roleId("clinic_owner"))).rejects.toThrow(/FORBIDDEN/);
    await expect(setMember(manager.user, other.member, doctor)).rejects.toThrow(/FORBIDDEN/);
    await expect(setMember(manager.user, ownerMember, doctor, "removed")).rejects.toThrow(/FORBIDDEN/);
    await expect(t.invite(manager.user, clinic, "x@example.test", doctor)).rejects.toThrow(/FORBIDDEN/);
    await expect(t.as(manager.user, "select public.save_clinic_role($1, null, 'Boss', array['refunds.approve'])", [clinic])).rejects.toThrow(/FORBIDDEN/);
    await expect(t.as(manager.user, "select public.set_member_permission($1, $2, 'audit.read', 'grant')", [clinic, other.member])).rejects.toThrow(/FORBIDDEN/);
    await setMember(manager.user, other.member, await t.roleId("receptionist"), "removed");
  });

  it("support custom roles but never edits to system roles", async () => {
    const { user, member } = await staff("n@example.test", "receptionist");
    const [role] = await t.as<{ id: string }>(owner, "select public.save_clinic_role($1, null, 'Nurse', array['patients.read','consultations.read']) as id", [clinic]);
    await setMember(owner, member, role!.id);
    expect(await t.can(user, clinic, "consultations.read")).toBe(true);
    expect(await t.can(user, clinic, "payments.record")).toBe(false);
    await t.as(owner, "select public.save_clinic_role($1, $2, 'Nurse', array['patients.read'])", [clinic, role!.id]);
    expect(await t.can(user, clinic, "consultations.read")).toBe(false);
    await expect(t.as(owner, "select public.save_clinic_role($1, $2, 'Hacked', '{}')", [clinic, await t.roleId("doctor")])).rejects.toThrow(/ROLE_NOT_FOUND/);
  });

  it("always keep one active owner", async () => {
    const second = await staff("o2@example.test", "clinic_owner");
    const first = await t.memberId(clinic, owner);
    const receptionist = await t.roleId("receptionist");
    await setMember(second.user, first, receptionist);
    await expect(t.admin("update public.clinic_members set status = 'removed' where id = $1", [second.member])).rejects.toThrow(/LAST_OWNER/);
    await expect(t.admin("delete from public.clinic_members where id = $1", [second.member])).rejects.toThrow(/LAST_OWNER/);
  });
});

describe("lapsed and suspended clinics", () => {
  it("become read-only, and still allow removing staff", async () => {
    const { user, member } = await staff("r@example.test", "receptionist");
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    expect(await t.can(user, clinic, "patients.read")).toBe(true);
    expect(await t.can(user, clinic, "patients.create")).toBe(false);
    expect(await t.as(owner, "update public.clinics set name = 'New name' returning id")).toEqual([]);
    await expect(t.invite(owner, clinic, "x@example.test", await t.roleId("doctor"))).rejects.toThrow(/CLINIC_READ_ONLY/);
    await setMember(owner, member, await t.roleId("receptionist"), "removed");
  });

  it("are controlled by platform admins with a recorded reason", async () => {
    const admin = await t.createUser("admin@example.test");
    await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
    t.secondStepDone.add(admin);
    const setStatus = (status: string, reason: string) => t.as(admin, "select public.platform_set_clinic_status($1, $2, $3)", [clinic, status, reason]);
    await expect(setStatus("suspended", " ")).rejects.toThrow(/REASON_REQUIRED/);
    await setStatus("suspended", "Unpaid invoice");
    expect(await t.can(owner, clinic, "patients.create")).toBe(false);
    await setStatus("active", "Paid in full");
    await t.admin("update public.subscriptions set status = 'suspended'");
    await t.as(admin, "select public.platform_extend_subscription($1, now() + interval '30 days', 'Renewed by phone')", [clinic]);
    expect(await t.can(owner, clinic, "patients.create")).toBe(true);
    expect(await t.as(admin, "select action from public.audit_logs")).toHaveLength(3);
    await t.admin("update public.platform_admins set status = 'revoked'");
    await expect(setStatus("suspended", "No longer admin")).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("audit and internal tables", () => {
  it("record changed field names without values, and cannot be altered", async () => {
    await t.as(owner, "update public.clinics set phone = '+923001234567' where id = $1", [clinic]);
    const [entry] = await t.as(owner, "select actor_id, metadata from public.audit_logs where action = 'clinics.updated'");
    expect(entry).toEqual({ actor_id: owner, metadata: { fields: ["phone"] } });
    await expect(t.admin("delete from public.audit_logs")).rejects.toThrow(/append-only/);
    await expect(t.admin("update public.audit_logs set action = 'x'")).rejects.toThrow(/append-only/);
    await expect(t.as(owner, "insert into public.audit_logs (action, resource_type) values ('fake', 'x')")).rejects.toThrow(/permission denied/);
  });

  it("keep protected columns and bookkeeping out of reach", async () => {
    await expect(t.as(owner, "update public.clinics set status = 'active'")).rejects.toThrow(/permission denied/);
    await expect(t.as(owner, "update public.clinics set slug = 'x-y-z'")).rejects.toThrow(/permission denied/);
    await expect(t.as(owner, "update public.subscriptions set expires_at = now() + interval '9 years'")).rejects.toThrow(/permission denied/);
    await expect(t.as(owner, "select * from public.clinic_counters")).rejects.toThrow(/permission denied/);
    await expect(t.as(owner, "select private.write_audit(null, 'fake', 'x', null)")).rejects.toThrow(/permission denied/);
  });

  it("rate limits by key, for the server only", async () => {
    const call = () => t.service("select public.consume_rate_limit('k', 2, 3600) as ok");
    expect([await call(), await call(), await call()].map(([row]) => row!.ok)).toEqual([true, true, false]);
    expect(await t.admin("select 1 from public.security_events")).toHaveLength(1);
    await expect(t.as(owner, "select public.consume_rate_limit('k', 2, 60)")).rejects.toThrow(/permission denied/);
  });
});
