import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, manager: string, reception: string, admin: string, otherAdmin: string, otherOwner: string;
let clinic: string, otherClinic: string;

const one = async <T>(actor: string, sql: string, params: unknown[]): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
const ask = async (actor = owner, id: string = randomUUID()) => { await one(actor, "public.create_support_request($1, $2, 'question', 'Printing', 'How do I print?')", [clinic, id]); return id; };
const thread = (id: string, actor = owner, clinicId = clinic) => one<{ status: string; messages: { author: string; body: string }[] } | null>(actor, "public.open_support_request($1, $2)", [clinicId, id]);
const reply = (id: string, close = false, actor = admin) => one(actor, "public.platform_reply_support($1, 'Use the print button', $2)", [id, close]);
const requestAccess = (actor = admin, hours = 4) => one(actor, "public.platform_request_access($1, 'Checking the email settings', $2)", [clinic, hours]);
const listAccess = (actor = owner) => t.as<{ id: string; state: string }>(actor, "select id, state from public.list_support_access($1)", [clinic]);
const decide = (id: string, approve: boolean, actor = owner) => one(actor, "public.decide_support_access($1, $2, $3)", [clinic, id, approve]);
const end = (id: string, actor = owner) => one(actor, "public.end_support_access($1, $2)", [clinic, id]);
const view = (actor = admin) => one<Record<string, unknown>>(actor, "public.platform_view_clinic($1)", [clinic]);
const approved = async () => { await requestAccess(); const id = (await listAccess())[0]!.id; await decide(id, true); return id; };

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, manager, reception, admin, otherAdmin, otherOwner] = await Promise.all(["owner", "m", "r", "admin", "admin2", "other"].map((name) => t.createUser(`${name}@example.test`))) as [string, string, string, string, string, string];
  for (const user of [admin, otherAdmin]) { await t.admin("insert into public.platform_admins (user_id) values ($1)", [user]); t.secondStepDone.add(user); }
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b");
  await t.addMember(owner, clinic, reception, "r@example.test", "receptionist");
  const member = await t.addMember(owner, clinic, manager, "m@example.test", "receptionist");
  await t.as(owner, "select public.set_member_permission($1, $2, 'clinic.settings.manage', 'grant')", [clinic, member]);
  await t.registerPatient(reception, clinic, "Ayesha Khan", "+923001234567", "3520112345671");
});

describe("support requests", () => {
  it("go back and forth, and reopen when the clinic writes again", async () => {
    const id = await ask();
    await ask(owner, id);
    await reply(id);
    expect(await thread(id)).toMatchObject({ status: "answered", messages: [{ body: "How do I print?" }, { author: "MediDesk support", body: "Use the print button" }] });
    await reply(id, true);
    await one(manager, "public.reply_support_request($1, $2, 'Still stuck')", [clinic, id]);
    expect(await thread(id)).toMatchObject({ status: "open" });
    expect(await t.as(admin, "select clinic, status, total::int from public.platform_list_support(true, 20, 0)")).toEqual([{ clinic: "Clinic clinic-a", status: "open", total: 1 }]);
  });

  it("belong to the clinic, and still work after its subscription lapses", async () => {
    const id = await ask();
    expect(await thread(id, otherOwner, otherClinic)).toBeNull();
    for (const actor of [reception, otherOwner, admin]) {
      await expect(thread(id, actor)).rejects.toThrow(/FORBIDDEN/);
      await expect(ask(actor)).rejects.toThrow(/FORBIDDEN/);
    }
    await expect(reply(id, false, owner)).rejects.toThrow(/FORBIDDEN/);
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    await ask();
    for (let sent = 2; sent < 10; sent += 1) await ask();
    await expect(ask()).rejects.toThrow(/RATE_LIMITED/);
  });
});

describe("support access", () => {
  it("shows nothing until an owner approves, and then only to that administrator", async () => {
    await expect(view()).rejects.toThrow(/SUPPORT_ACCESS_REQUIRED/);
    await requestAccess();
    await expect(requestAccess()).rejects.toThrow(/SUPPORT_ACCESS_WAITING/);
    await expect(view()).rejects.toThrow(/SUPPORT_ACCESS_REQUIRED/);
    const id = (await listAccess(manager))[0]!.id;
    for (const actor of [manager, reception, admin, otherOwner]) await expect(decide(id, true, actor)).rejects.toThrow(/FORBIDDEN/);
    await decide(id, true);
    await expect(decide(id, true)).rejects.toThrow(/SUPPORT_ACCESS_NOT_OPEN/);
    expect(await view()).toMatchObject({ staff_count: 3, counts: { patients: 1 } });
    await expect(view(otherAdmin)).rejects.toThrow(/SUPPORT_ACCESS_REQUIRED/);
    await expect(view(owner)).rejects.toThrow(/FORBIDDEN/);
  });

  it("never includes a patient, and opens no other door", async () => {
    await approved();
    expect(JSON.stringify(await view())).not.toMatch(/Ayesha|923001234567|3520112345671/);
    for (const table of ["patients", "appointments", "clinic_members", "consultations", "documents"]) expect(await t.as(admin, `select 1 from public.${table}`), table).toEqual([]);
    expect(await t.can(admin, clinic, "patients.read")).toBe(false);
    await expect(t.as(admin, "select * from public.unpaid_report($1, 20, 0)", [clinic])).rejects.toThrow(/FORBIDDEN/);
  });

  it("is in the clinic's audit log, once for each sitting", async () => {
    await approved();
    await view();
    await view();
    const actions = (await t.as<{ action: string }>(owner, "select action from public.audit_logs where action like '%support%' order by action")).map(({ action }) => action);
    expect(actions).toEqual(["platform.support_access_requested", "platform.support_viewed", "support.access_approved"]);
  });

  it("stops when the time is up, or when either side ends it", async () => {
    await approved();
    await t.admin("update public.support_access_grants set decided_at = now() - interval '5 hours', expires_at = now() - interval '1 hour'");
    await expect(view()).rejects.toThrow(/SUPPORT_ACCESS_REQUIRED/);
    expect((await listAccess())[0]!.state).toBe("expired");
    const second = await approved();
    await expect(end(second, manager)).rejects.toThrow(/FORBIDDEN/);
    await end(second);
    await expect(view()).rejects.toThrow(/SUPPORT_ACCESS_REQUIRED/);
    const third = await approved();
    await expect(one(otherAdmin, "public.platform_end_access($1)", [third])).rejects.toThrow(/SUPPORT_ACCESS_NOT_OPEN/);
    await one(admin, "public.platform_end_access($1)", [third]);
    await expect(end(third)).rejects.toThrow(/SUPPORT_ACCESS_NOT_OPEN/);
  });

  it("cannot be longer than three days, and an old question cannot be approved", async () => {
    await expect(requestAccess(admin, 100)).rejects.toThrow(/hours_check/);
    await requestAccess();
    await t.admin("update public.support_access_grants set requested_at = now() - interval '8 days'");
    await expect(decide((await listAccess())[0]!.id, true)).rejects.toThrow(/SUPPORT_ACCESS_NOT_OPEN/);
    await requestAccess();
  });
});

it("the overview counts clinics and money, for administrators only", async () => {
  await ask();
  expect(await one(admin, "public.platform_overview()", [])).toMatchObject({ trial: 2, paying: 0, lapsed: 0, new_this_month: 2, received_this_month_minor: 0, open_support: 1, ending_soon: [{ state: "trial" }, { state: "trial" }] });
  await expect(one(owner, "public.platform_overview()", [])).rejects.toThrow(/FORBIDDEN/);
});
