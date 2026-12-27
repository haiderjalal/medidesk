import { beforeEach, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, clinic: string;

const addFactor = (user: string, status = "verified") =>
  t.admin("insert into auth.mfa_factors (user_id, status) values ($1, $2)", [user, status]);

beforeEach(async () => {
  t = await TestDatabase.create();
  owner = await t.createUser("owner@example.test");
  clinic = await t.createClinic(owner, "my-clinic");
});

it("a password alone gives no clinic access once an authenticator is set up", async () => {
  await addFactor(owner);
  for (const table of ["clinics", "clinic_locations", "subscriptions", "audit_logs", "clinic_invitations"]) {
    expect(await t.as(owner, `select 1 from public.${table}`), table).toEqual([]);
  }
  expect(await t.as(owner, "select * from public.get_my_access($1)", [clinic])).toEqual([]);
  expect(await t.can(owner, clinic, "patients.read")).toBe(false);
  await expect(t.invite(owner, clinic, "x@example.test", await t.roleId("doctor"))).rejects.toThrow(/FORBIDDEN/);
  await expect(t.createClinic(owner, "second-clinic")).rejects.toThrow(/EMAIL_NOT_CONFIRMED/);

  t.secondStepDone.add(owner);
  expect(await t.can(owner, clinic, "patients.read")).toBe(true);
  expect(await t.as(owner, "select 1 from public.clinics")).toHaveLength(1);
});

it("invitations cannot be accepted before the second step", async () => {
  const user = await t.createUser("r@example.test");
  const token = await t.invite(owner, clinic, "r@example.test", await t.roleId("receptionist"));
  await addFactor(user);
  await expect(t.as(user, "select public.accept_invitation($1)", [token])).rejects.toThrow(/INVITATION_INVALID/);
  t.secondStepDone.add(user);
  await t.as(user, "select public.accept_invitation($1)", [token]);
});

it("an unfinished setup locks nobody out", async () => {
  await addFactor(owner, "unverified");
  expect(await t.can(owner, clinic, "patients.read")).toBe(true);
});

it("platform admins need the second step even without an authenticator", async () => {
  const admin = await t.createUser("admin@example.test");
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
  expect(await t.as(admin, "select 1 from public.clinics")).toEqual([]);
  await expect(t.as(admin, "select public.platform_set_clinic_status($1, 'suspended', 'Testing')", [clinic])).rejects.toThrow(/FORBIDDEN/);
  // They can still see their own admin row, so the app can send them to set it up.
  expect(await t.as(admin, "select 1 from public.platform_admins")).toHaveLength(1);
  t.secondStepDone.add(admin);
  expect(await t.as(admin, "select 1 from public.clinics")).toHaveLength(1);
});
