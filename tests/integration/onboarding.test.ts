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

describe("clinic registration", () => {
  it("creates the owner, location, counters, trial and audit entry together", async () => {
    const [access] = await t.as(owner, "select * from public.get_my_access($1)", [clinic]);
    expect(access).toMatchObject({ role_key: "clinic_owner", is_doctor: false, is_writable: true });
    const [counts] = await t.admin(`select
      (select count(*)::int from public.clinic_locations) as locations,
      (select count(*)::int from public.clinic_counters) as counters,
      (select status from public.subscriptions) as subscription,
      (select count(*)::int from public.audit_logs where action = 'clinic.created') as audits`);
    expect(counts).toEqual({ locations: 1, counters: 3, subscription: "trialing", audits: 1 });
  });

  it("requires a confirmed email and a free, valid, unreserved address", async () => {
    const unconfirmed = await t.createUser("new@example.test", false);
    await expect(t.createClinic(unconfirmed, "other")).rejects.toThrow(/EMAIL_NOT_CONFIRMED/);
    await expect(t.createClinic(owner, "my-clinic")).rejects.toThrow(/SLUG_TAKEN/);
    await expect(t.createClinic(owner, "admin")).rejects.toThrow(/check constraint/);
    await expect(t.createClinic(owner, "Bad Slug")).rejects.toThrow(/check constraint/);
    expect(await t.admin("select 1 from public.clinics")).toHaveLength(1);
  });
});

describe("invitations", () => {
  it("work once, only for the invited confirmed address, and never expose the hash", async () => {
    const doctor = await t.createUser("doc@example.test");
    const thief = await t.createUser("thief@example.test");
    const token = await t.invite(owner, clinic, "DOC@example.test ", await t.roleId("doctor"));
    await expect(t.as(thief, "select public.accept_invitation($1)", [token])).rejects.toThrow(/INVITATION_INVALID/);
    expect(await t.as(thief, "select * from public.get_invitation($1)", [token])).toEqual([]);
    expect(await t.as(doctor, "select * from public.get_invitation($1)", [token])).toEqual([{ clinic_name: "Clinic my-clinic", role_name: "Doctor" }]);
    await t.as(doctor, "select public.accept_invitation($1)", [token]);
    await expect(t.as(doctor, "select public.accept_invitation($1)", [token])).rejects.toThrow(/INVITATION_INVALID/);
    const [access] = await t.as(doctor, "select is_doctor from public.get_my_access($1)", [clinic]);
    expect(access).toEqual({ is_doctor: true });
    await expect(t.as(owner, "select token_hash from public.clinic_invitations")).rejects.toThrow(/permission denied/);
  });

  it("stop working when expired, revoked or replaced", async () => {
    const user = await t.createUser("r@example.test");
    const role = await t.roleId("receptionist");
    const accept = (token: string) => t.as(user, "select public.accept_invitation($1)", [token]);
    const replaced = await t.invite(owner, clinic, "r@example.test", role);
    const revoked = await t.invite(owner, clinic, "r@example.test", role);
    await expect(accept(replaced)).rejects.toThrow(/INVITATION_INVALID/);
    const [open] = await t.as(owner, "select id from public.clinic_invitations where revoked_at is null");
    await t.as(owner, "select public.revoke_invitation($1, $2)", [clinic, open!.id]);
    await expect(accept(revoked)).rejects.toThrow(/INVITATION_INVALID/);
    const expired = await t.invite(owner, clinic, "r@example.test", role);
    await t.admin("update public.clinic_invitations set expires_at = now() - interval '1 minute' where revoked_at is null");
    await expect(accept(expired)).rejects.toThrow(/INVITATION_INVALID/);
  });

  it("do not let a suspended member back in", async () => {
    const { user, member } = await staff("r@example.test", "receptionist");
    await setMember(owner, member, await t.roleId("receptionist"), "suspended");
    await expect(t.invite(owner, clinic, "r@example.test", await t.roleId("doctor"))).rejects.toThrow(/ALREADY_MEMBER/);
    expect(await t.can(user, clinic, "patients.read")).toBe(false);
  });

  it("let a removed member rejoin without their old exceptions", async () => {
    const { user, member } = await staff("r@example.test", "receptionist");
    await t.as(owner, "select public.set_member_permission($1, $2, 'consultations.read', 'grant')", [clinic, member]);
    await setMember(owner, member, await t.roleId("receptionist"), "removed");
    await t.addMember(owner, clinic, user, "r@example.test", "receptionist");
    expect(await t.can(user, clinic, "patients.read")).toBe(true);
    expect(await t.can(user, clinic, "consultations.read")).toBe(false);
  });
});
