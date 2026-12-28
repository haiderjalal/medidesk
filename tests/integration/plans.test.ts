import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, admin: string, doctor: string;
let clinic: string;

const one = async <T>(actor: string, sql: string, params: unknown[]): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
const IN_A_MONTH = new Date(Date.now() + 30 * 86_400_000).toISOString();
const savePlan = (doctors: number | null, staff: number | null, name = "Basic", actor = admin, planId: string | null = null, price = 500000) =>
  one<string>(actor, "public.platform_save_plan($1, $2, $3, 'month', null, $4, $5, true)", [planId, name, price, doctors, staff]);
const setPlan = (plan: string, { payment = randomUUID(), amount = 500000, method = "bank_transfer", reference = "TX-1", actor = admin, until = IN_A_MONTH } = {}) =>
  one(actor, "public.platform_set_plan($1, $2, $3, $4, $5, $6, $7, 'Paid for January')", [clinic, plan, until, payment, amount, method, reference]);
interface Plan { name: string; status: string; limits: Record<string, number>; staff: number; doctors: number; is_writable: boolean; payments: { id: string; amount_minor: number; is_void: boolean }[] }
const getPlan = (actor = owner) => one<Plan>(actor, "public.get_clinic_plan($1)", [clinic]);
const invite = async (email: string, role = "receptionist") => t.invite(owner, clinic, email, await t.roleId(role));
const join = async (email: string, role = "receptionist") => { const user = await t.createUser(email); return { user, member: await t.addMember(owner, clinic, user, email, role) }; };
const update = async (member: string, status: string, role = "receptionist") => one(owner, "public.update_member($1, $2, $3, $4)", [clinic, member, await t.roleId(role), status]);

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, admin, doctor] = await Promise.all(["owner", "admin", "d"].map((name) => t.createUser(`${name}@example.test`))) as [string, string, string];
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
  t.secondStepDone.add(admin);
  clinic = await t.createClinic(owner, "clinic-a");
  await t.addMember(owner, clinic, doctor, "d@example.test", "doctor");
});

describe("plans", () => {
  it("are written only by administrators, who must have passed the second step", async () => {
    await expect(savePlan(1, 2, "Mine", owner)).rejects.toThrow(/FORBIDDEN/);
    t.secondStepDone.delete(admin);
    await expect(savePlan(1, 2)).rejects.toThrow(/FORBIDDEN/);
    await expect(t.as(owner, "update public.subscription_plans set price_minor = 0")).rejects.toThrow(/permission denied/);
  });

  it("keep their interval, refuse repeated names and free prices, and never withdraw the trial", async () => {
    const plan = await savePlan(1, 3);
    await expect(savePlan(2, 4, " basic ")).rejects.toThrow(/NAME_TAKEN/);
    await expect(savePlan(2, 4, "Free", admin, null, 0)).rejects.toThrow(/invalid plan/);
    await expect(savePlan(0, 4, "None")).rejects.toThrow(/limits_check/);
    await savePlan(null, 5, "Basic", admin, plan, 600000);
    expect(await t.admin("select price_minor::int, limits from public.subscription_plans where id = $1", [plan])).toEqual([{ price_minor: 600000, limits: { max_staff: 5 } }]);
    const [trial] = await t.admin<{ id: string }>("select id from public.subscription_plans where key = 'trial'");
    const saveTrial = (active: boolean) => one(admin, "public.platform_save_plan($1, 'Trial', 0, 'trial', 30, null, 5, $2)", [trial!.id, active]);
    await expect(saveTrial(false)).rejects.toThrow(/invalid plan/);
    await saveTrial(true);
    const other = await t.createClinic(await t.createUser("o2@example.test"), "clinic-b");
    expect(await t.admin("select round(extract(epoch from expires_at - starts_at) / 86400)::int as days from public.subscriptions where clinic_id = $1", [other])).toEqual([{ days: 30 }]);
  });
});

describe("subscriptions", () => {
  it("start with a recorded payment, once, and show it to the owner", async () => {
    const plan = await savePlan(2, 5);
    const payment = randomUUID();
    await setPlan(plan, { payment });
    await setPlan(plan, { payment });
    await expect(setPlan(plan, { payment, amount: 1 })).rejects.toThrow(/ALREADY_RECORDED/);
    expect(await getPlan()).toMatchObject({ name: "Basic", status: "active", staff: 2, doctors: 1, limits: { max_doctors: 2, max_staff: 5 }, payments: [{ id: payment, amount_minor: 500000, is_void: false }] });
    expect(await t.admin("select event_type, old_status, new_status from public.subscription_events where event_type = 'plan_set'")).toEqual([{ event_type: "plan_set", old_status: "trialing", new_status: "active" }]);
    await expect(getPlan(doctor)).rejects.toThrow(/FORBIDDEN/);
  });

  it("refuse a past date, the trial, a missing reference, and anyone but an administrator", async () => {
    const plan = await savePlan(2, 5);
    await expect(setPlan(plan, { until: "2020-01-01" })).rejects.toThrow(/INVALID_DATE/);
    await expect(setPlan(plan, { reference: " " })).rejects.toThrow(/REFERENCE_REQUIRED/);
    await expect(setPlan(plan, { actor: owner })).rejects.toThrow(/FORBIDDEN/);
    await expect(setPlan((await t.admin<{ id: string }>("select id from public.subscription_plans where key = 'trial'"))[0]!.id)).rejects.toThrow(/PLAN_NOT_FOUND/);
    await setPlan(plan, { amount: 0, method: "cash", reference: "" });
    expect((await getPlan()).payments).toEqual([]);
  });

  it("keep a mistaken payment on record, cancelled with a reason", async () => {
    const payment = randomUUID();
    await setPlan(await savePlan(2, 5), { payment });
    const cancel = (actor = admin) => one(actor, "public.platform_void_payment($1, 'Entered twice')", [payment]);
    await expect(cancel(owner)).rejects.toThrow(/FORBIDDEN/);
    await cancel();
    await expect(cancel()).rejects.toThrow(/PAYMENT_NOT_FOUND/);
    expect(await getPlan()).toMatchObject({ is_writable: true, payments: [{ is_void: true }] });
    await expect(t.admin("delete from public.subscription_payments")).rejects.toThrow(/cannot be changed/);
    await expect(t.admin("update public.subscription_payments set amount_minor = 1")).rejects.toThrow(/cannot be changed/);
    expect(await t.as(admin, "select void_reason, total::int from public.platform_list_payments(null, 20, 0)")).toEqual([{ void_reason: "Entered twice", total: 1 }]);
    await expect(t.as(owner, "select * from public.platform_list_payments(null, 20, 0)")).rejects.toThrow(/FORBIDDEN/);
  });

  it("can still be seen by the owner after they lapse", async () => {
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    expect(await getPlan()).toMatchObject({ is_writable: false });
  });
});

describe("a full plan", () => {
  it("counts open invitations, and stops new ones", async () => {
    await setPlan(await savePlan(1, 3));
    await expect(invite("d2@example.test", "doctor")).rejects.toThrow(/PLAN_LIMIT_DOCTORS/);
    await invite("r1@example.test");
    await invite("r1@example.test");
    await expect(invite("r2@example.test")).rejects.toThrow(/PLAN_LIMIT_STAFF/);
  });

  it("stops someone joining, returning or becoming a doctor, however it is done", async () => {
    const [first, second] = [await join("r1@example.test"), await join("r2@example.test")];
    await update(second.member, "suspended");
    const token = await invite("late@example.test");
    const late = await t.createUser("late@example.test");
    await setPlan(await savePlan(1, 3));
    await expect(t.as(late, "select public.accept_invitation($1)", [token])).rejects.toThrow(/PLAN_LIMIT_STAFF/);
    await expect(update(second.member, "active")).rejects.toThrow(/PLAN_LIMIT_STAFF/);
    await expect(update(first.member, "active", "doctor")).rejects.toThrow(/PLAN_LIMIT_DOCTORS/);
    await update(first.member, "suspended");
    await update(second.member, "active");
    expect((await getPlan()).staff).toBe(3);
  });

  it("never blocks patient care or anyone already there, even when the clinic is over the limit", async () => {
    const { user, member } = await join("r1@example.test");
    await setPlan(await savePlan(1, 1));
    const patient = await t.registerPatient(user, clinic, "Ayesha Khan");
    expect(await one<string>(doctor, "public.start_consultation($1, $2, null)", [clinic, patient])).toBeTruthy();
    await update(member, "active", "billing_staff");
    await update(member, "removed", "billing_staff");
  });
});
