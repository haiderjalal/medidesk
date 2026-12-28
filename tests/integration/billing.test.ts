import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, billing: string, otherOwner: string, admin: string;
let clinic: string, otherClinic: string, patient: string, secondPatient: string, otherPatient: string, visit: string;

const FEE = 200_000;
const one = async <T>(actor: string, sql: string, params: unknown[]): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;

interface Line { service_id: string | null; description: string; quantity: number; unit_price_minor: number }
interface Draft { id?: string; revision?: number; patientId?: string; items?: Line[]; discount?: number; reason?: string; note?: string; issue?: boolean; actor?: string; clinicId?: string; appointment?: string | null; doctorId?: string | null }
const line = (quantity = 1): Line => ({ service_id: visit, description: "Consultation", quantity, unit_price_minor: FEE });
const extra = (price: number, description = "Dressing"): Line => ({ service_id: null, description, quantity: 1, unit_price_minor: price });

async function save({ id = randomUUID(), revision = 0, patientId = patient, items = [line()], discount = 0, reason = "", note = "", issue = true, actor = reception, clinicId = clinic, appointment = null, doctorId = doctor }: Draft = {}): Promise<string> {
  await one(actor, "public.save_invoice($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)", [clinicId, id, revision, patientId, appointment, doctorId, JSON.stringify(items), discount, reason, note, issue]);
  return id;
}
type Split = Record<string, number>;
const allocations = (split: Split) => JSON.stringify(Object.entries(split).map(([invoice_id, amount_minor]) => ({ invoice_id, amount_minor })));
async function pay(split: Split, { id = randomUUID() as string, actor = reception, method = "cash", reference = "", patientId = patient, clinicId = clinic } = {}): Promise<string> {
  await one(actor, "public.record_payment($1, $2, $3, $4, $5, $6)", [clinicId, id, patientId, method, reference, allocations(split)]);
  return id;
}
async function refund(payment: string, split: Split, { id = randomUUID() as string, actor = owner, method = "cash", reason = "Paid twice", clinicId = clinic } = {}): Promise<string> {
  await one(actor, "public.record_refund($1, $2, $3, $4, '', $5, $6)", [clinicId, id, payment, method, reason, allocations(split)]);
  return id;
}
const cancel = (id: string, actor = reception, reason = "Wrong patient") => one(actor, "public.void_invoice($1, $2, $3)", [clinic, id, reason]);
interface Opened { status: string; number: string | null; revision: number; total_minor: number; discount_minor: number; paid_minor: number; items: Line[]; payments: { number: string; amount_minor: number; refunded_minor: number }[]; issued: { patient: { name: string } } | null }
const open = (id: string, actor = reception) => one<Opened>(actor, "public.open_invoice($1, $2)", [clinic, id]);
const owed = async (patientId = patient) => Number(await one(reception, "public.get_patient_balance($1, $2)", [clinic, patientId]));
const list = async (state = "all", query = "", patientId: string | null = null) => (await t.as<{ id: string }>(reception, "select id from public.list_invoices($1, $2, $3, $4, null, 20, 0)", [clinic, state, query, patientId])).map((row) => row.id);

/** Every balance worked out from the source tables must match the journal, for every patient. */
async function expectJournalToReconcile(): Promise<void> {
  expect(await t.admin(`
    with source as (
      select i.clinic_id, i.patient_id, sum(case when i.status = 'issued' then i.total_minor else 0 end)
        - coalesce((select sum(a.amount_minor) from public.payment_allocations a where a.clinic_id = i.clinic_id and a.patient_id = i.patient_id), 0) as owed
      from public.invoices i group by i.clinic_id, i.patient_id
    ), journal as (select clinic_id, patient_id, sum(amount_minor) as owed from public.financial_transactions group by clinic_id, patient_id)
    select * from source s full join journal j using (clinic_id, patient_id) where coalesce(s.owed, 0) <> coalesce(j.owed, 0)`)).toEqual([]);
  expect(await t.admin(`
    select p.id from public.payments p where p.amount_minor <> (select sum(a.amount_minor) from public.payment_allocations a where a.payment_id = p.id and a.refund_id is null)
    union all select r.id from public.refunds r where -r.amount_minor <> (select sum(a.amount_minor) from public.payment_allocations a where a.refund_id = r.id)
    union all select i.id from public.invoices i where (select coalesce(sum(a.amount_minor), 0) from public.payment_allocations a where a.invoice_id = i.id) not between 0 and i.total_minor`)).toEqual([]);
}

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, billing, otherOwner, admin] = await Promise.all(["owner", "r", "d", "b", "other", "admin"].map((name) => t.createUser(`${name}@example.test`))) as [string, string, string, string, string, string];
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
  t.secondStepDone.add(admin);
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b", true);
  for (const [user, email, role] of [[reception, "r", "receptionist"], [doctor, "d", "doctor"], [billing, "b", "billing_staff"]] as const) await t.addMember(owner, clinic, user, `${email}@example.test`, role);
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan");
  secondPatient = await t.registerPatient(reception, clinic, "Usman Tariq");
  otherPatient = await t.registerPatient(otherOwner, otherClinic, "Bilal Ahmed");
  visit = await one(owner, "public.save_service($1, null, 'Consultation', 20, $2, true, $3)", [clinic, FEE, [doctor]]);
});

describe("invoices", () => {
  it("add up, take a discount with a reason, and are numbered only when issued", async () => {
    const id = await save({ items: [line(2), extra(50_050)], discount: 50_050, issue: false });
    expect(await open(id)).toMatchObject({ status: "draft", number: null, revision: 1, total_minor: 400_000 });
    expect(await owed()).toBe(0);
    await expect(save({ id, revision: 1, items: [line(2), extra(50_050)], discount: 50_050 })).rejects.toThrow(/DISCOUNT_REASON_REQUIRED/);
    await save({ id, revision: 1, items: [line(2), extra(50_050)], discount: 50_050, reason: "Staff family" });
    expect(await open(id)).toMatchObject({ status: "issued", number: "INV-000001", discount_minor: 50_050, total_minor: 400_000, issued: { patient: { name: "Ayesha Khan" } } });
    expect(await owed()).toBe(400_000);
    expect((await open(await save())).number).toBe("INV-000002");
    expect(await t.admin("select action from public.audit_logs where action like 'invoice.%' order by action")).toEqual([{ action: "invoice.discounted" }, { action: "invoice.issued" }, { action: "invoice.issued" }]);
  });

  it("charge a service at its fee, so a lower price has to be a discount", async () => {
    await expect(save({ items: [{ ...line(), unit_price_minor: 100 }] })).rejects.toThrow(/PRICE_CHANGED/);
    await expect(save({ discount: FEE + 1, reason: "Too generous" })).rejects.toThrow(/DISCOUNT_TOO_LARGE/);
    await expect(save({ discount: -1 })).rejects.toThrow(/DISCOUNT_TOO_LARGE/);
    await expect(save({ items: [] })).rejects.toThrow(/INVOICE_EMPTY/);
    await expect(save({ items: [line(), extra(-5)] })).rejects.toThrow(/unit_price_minor_check/);
    await expect(save({ items: [{ ...line(), quantity: 0 }] })).rejects.toThrow(/quantity_check/);
    expect(await t.admin("select 1 from public.invoices")).toEqual([]);
  });

  it("a repeated save changes nothing, and an outdated one is refused", async () => {
    const id = await save();
    await save({ id });
    expect(await t.admin("select count(*)::int as n from public.financial_transactions")).toEqual([{ n: 1 }]);
    const draft = await save({ issue: false });
    await save({ id: draft, revision: 1, note: "Second tab", issue: false });
    await expect(save({ id: draft, revision: 1, note: "Old tab", issue: false })).rejects.toThrow(/DRAFT_CHANGED/);
  });

  it("cannot be changed once issued, even by the database owner", async () => {
    const id = await save();
    await expect(save({ id, revision: 1, items: [line(3)] })).rejects.toThrow(/INVOICE_FINISHED/);
    await expect(t.admin("update public.invoices set total_minor = 0, subtotal_minor = 0 where id = $1", [id])).rejects.toThrow(/INVOICE_FINISHED/);
    await expect(t.admin("update public.invoice_items set quantity = 9 where invoice_id = $1", [id])).rejects.toThrow(/INVOICE_FINISHED/);
    await expect(t.admin("delete from public.invoices where id = $1", [id])).rejects.toThrow(/INVOICE_FINISHED/);
    await expect(one(reception, "public.discard_invoice($1, $2)", [clinic, id])).rejects.toThrow(/INVOICE_FINISHED/);
  });

  it("are cancelled with a reason, but not while they hold money", async () => {
    const id = await save();
    await expect(cancel(id, reception, "no")).rejects.toThrow(/REASON_REQUIRED/);
    const payment = await pay({ [id]: 50_000 });
    await expect(cancel(id)).rejects.toThrow(/INVOICE_HAS_PAYMENT/);
    await refund(payment, { [id]: 50_000 });
    await cancel(id);
    expect(await open(id)).toMatchObject({ status: "voided", number: "INV-000001" });
    expect(await owed()).toBe(0);
    await expect(cancel(id)).rejects.toThrow(/INVOICE_NOT_OPEN/);
    await expect(pay({ [id]: 100 })).rejects.toThrow(/INVOICE_NOT_OPEN/);
    await expectJournalToReconcile();
  });

  it("can be listed by state and found by name or number", async () => {
    const [unpaid, paid, draft, voided] = [await save(), await save({ patientId: secondPatient }), await save({ issue: false }), await save()];
    await pay({ [paid]: FEE }, { patientId: secondPatient });
    await cancel(voided);
    expect([await list("unpaid"), await list("paid"), await list("draft"), await list("voided")]).toEqual([[unpaid], [paid], [draft], [voided]]);
    expect(await list("all", "usman")).toEqual([paid]);
    expect(await list("all", "inv-000001")).toEqual([unpaid]);
    expect(await list("all", "%")).toEqual([]);
    expect(await list("all", "", secondPatient)).toEqual([paid]);
    await one(reception, "public.discard_invoice($1, $2)", [clinic, draft]);
    expect(await list()).toHaveLength(3);
  });

  it("belong to the patient's own appointment", async () => {
    const [row] = await t.admin<{ id: string }>("insert into public.appointments (clinic_id, patient_id, doctor_id, service_id, starts_at, ends_at, status, idempotency_key, created_by) values ($1, $2, $3, $4, now(), now() + interval '20 minutes', 'completed', gen_random_uuid(), $3) returning id", [clinic, patient, doctor, visit]);
    await expect(save({ patientId: secondPatient, appointment: row!.id })).rejects.toThrow(/APPOINTMENT_NOT_FOUND/);
    expect((await open(await save({ appointment: row!.id }))).status).toBe("issued");
  });
});

describe("payments", () => {
  it("can be partial, and never more than is owed", async () => {
    const id = await save();
    await pay({ [id]: 150_000 });
    expect(await open(id)).toMatchObject({ paid_minor: 150_000 });
    await expect(pay({ [id]: 50_001 })).rejects.toThrow(/OVERPAID/);
    await pay({ [id]: 50_000 }, { method: "easypaisa", reference: "TX-9" });
    expect((await open(id)).payments.map((row) => row.number)).toEqual(["RCT-000001", "RCT-000002"]);
    expect(await owed()).toBe(0);
    await expectJournalToReconcile();
  });

  it("can settle several of the patient's invoices, all or nothing", async () => {
    const [first, second] = [await save(), await save({ items: [extra(30_000)] })];
    await expect(pay({ [first]: FEE, [second]: 30_001 })).rejects.toThrow(/OVERPAID/);
    expect(await owed()).toBe(FEE + 30_000);
    await pay({ [first]: FEE, [second]: 10_000 });
    expect([(await open(first)).paid_minor, (await open(second)).paid_minor]).toEqual([FEE, 10_000]);
    const theirs = await save({ patientId: secondPatient });
    await expect(pay({ [second]: 100, [theirs]: 100 })).rejects.toThrow(/INVOICE_NOT_FOUND/);
    await expectJournalToReconcile();
  });

  it("are recorded once when sent twice", async () => {
    const id = await save();
    const payment = await pay({ [id]: 100_000 });
    await pay({ [id]: 100_000 }, { id: payment });
    expect((await open(id)).paid_minor).toBe(100_000);
    await expect(pay({ [id]: 90_000 }, { id: payment })).rejects.toThrow(/ALREADY_RECORDED/);
  });

  it("need a transaction number for a mobile wallet, and a sensible amount", async () => {
    const id = await save();
    await expect(pay({ [id]: 100 }, { method: "jazzcash" })).rejects.toThrow(/REFERENCE_REQUIRED/);
    await expect(pay({ [id]: 100 }, { method: "bitcoin" })).rejects.toThrow(/method_check/);
    for (const amount of [0, -100, 0.5]) await expect(pay({ [id]: amount })).rejects.toThrow();
    await expect(one(reception, "public.record_payment($1, $2, $3, 'cash', '', $4)", [clinic, randomUUID(), patient, JSON.stringify([1, 2].map(() => ({ invoice_id: id, amount_minor: 150_000 })))])).rejects.toThrow(/invalid allocations/);
    expect(await owed()).toBe(FEE);
  });

  it("and everything written about money cannot be edited or deleted", async () => {
    const id = await save();
    await refund(await pay({ [id]: FEE }), { [id]: 1_000 });
    for (const table of ["payments", "refunds", "payment_allocations", "financial_transactions"]) {
      await expect(t.admin(`update public.${table} set amount_minor = amount_minor`), table).rejects.toThrow(/append-only/);
      await expect(t.admin(`delete from public.${table}`), table).rejects.toThrow(/append-only/);
      await expect(t.admin(`truncate public.${table} cascade`), table).rejects.toThrow(/append-only/);
    }
  });
});

describe("refunds", () => {
  it("are separate entries that make the amount owed again", async () => {
    const id = await save();
    const payment = await pay({ [id]: FEE });
    const first = await refund(payment, { [id]: 50_000 });
    await refund(payment, { [id]: 50_000 }, { id: first });
    expect(await open(id)).toMatchObject({ paid_minor: 150_000, payments: [{ amount_minor: FEE, refunded_minor: 50_000 }] });
    expect(await owed()).toBe(50_000);
    await expect(refund(payment, { [id]: 150_001 })).rejects.toThrow(/REFUND_TOO_LARGE/);
    await expect(refund(payment, { [id]: 100 }, { reason: "no" })).rejects.toThrow(/REASON_REQUIRED/);
    await refund(payment, { [id]: 150_000 });
    await expect(refund(payment, { [id]: 1 })).rejects.toThrow(/REFUND_TOO_LARGE/);
    await expectJournalToReconcile();
  });

  it("cannot be taken from an invoice the payment never touched", async () => {
    const [paid, other] = [await save(), await save()];
    const payment = await pay({ [paid]: FEE });
    await pay({ [other]: FEE });
    await expect(refund(payment, { [other]: 100 })).rejects.toThrow(/REFUND_TOO_LARGE/);
  });
});

describe("access", () => {
  it("only the owner refunds, and doctors do not see billing", async () => {
    const id = await save();
    const payment = await pay({ [id]: FEE });
    for (const actor of [reception, billing, doctor, otherOwner, admin]) await expect(refund(payment, { [id]: 100 }, { actor })).rejects.toThrow(/FORBIDDEN/);
    for (const actor of [doctor, otherOwner, admin]) {
      await expect(save({ actor })).rejects.toThrow(/FORBIDDEN/);
      await expect(pay({ [id]: 100 }, { actor })).rejects.toThrow(/FORBIDDEN/);
      await expect(cancel(id, actor)).rejects.toThrow(/FORBIDDEN/);
      await expect(open(id, actor)).rejects.toThrow(/FORBIDDEN/);
      for (const call of ["list_invoices($1, 'all', '', null, null, 20, 0)", "list_payments($1, 20, 0)", "collection_report($1, current_date, current_date)"]) await expect(t.as(actor, `select * from public.${call}`, [clinic])).rejects.toThrow(/FORBIDDEN/);
      await expect(one(actor, "public.open_payment($1, $2)", [clinic, payment])).rejects.toThrow(/FORBIDDEN/);
      await expect(one(actor, "public.get_patient_balance($1, $2)", [clinic, patient])).rejects.toThrow(/FORBIDDEN/);
    }
    await expect(t.as(reception, "select public.collection_report($1, current_date, current_date)", [clinic])).rejects.toThrow(/FORBIDDEN/);
  });

  it("keeps clinics apart, even when someone knows the other clinic's IDs", async () => {
    const id = await save();
    const payment = await pay({ [id]: 1_000 });
    const theirs = { actor: otherOwner, clinicId: otherClinic, patientId: otherPatient, doctorId: null };
    expect(await one(otherOwner, "public.open_invoice($1, $2)", [otherClinic, id])).toBeNull();
    expect(await one(otherOwner, "public.open_payment($1, $2)", [otherClinic, payment])).toBeNull();
    await expect(save({ ...theirs, items: [line()] })).rejects.toThrow(/PRICE_CHANGED/);
    await expect(save({ ...theirs, items: [extra(100)], id })).rejects.toThrow(/INVOICE_NOT_FOUND/);
    await expect(save({ ...theirs, items: [extra(100)], patientId: patient })).rejects.toThrow(/PATIENT_NOT_FOUND/);
    await expect(save({ ...theirs, items: [extra(100)], doctorId: doctor })).rejects.toThrow(/DOCTOR_UNAVAILABLE/);
    await expect(pay({ [id]: 100 }, theirs)).rejects.toThrow(/INVOICE_NOT_FOUND/);
    await expect(refund(payment, { [id]: 100 }, theirs)).rejects.toThrow(/PAYMENT_NOT_FOUND/);
    expect((await open(await save())).number).toBe("INV-000002");
    await save({ ...theirs, items: [extra(100)] });
    expect(await t.admin("select number from public.invoices where clinic_id = $1", [otherClinic])).toEqual([{ number: "INV-000001" }]);
  });

  it("stops new billing, but not reading, when the subscription has ended", async () => {
    const id = await save();
    const payment = await pay({ [id]: 1_000 });
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    for (const attempt of [() => save(), () => pay({ [id]: 100 }), () => cancel(id), () => refund(payment, { [id]: 100 })]) await expect(attempt()).rejects.toThrow(/CLINIC_READ_ONLY/);
    expect((await open(id)).paid_minor).toBe(1_000);
  });
});

it("reports the clinic's own day, by method, person and doctor", async () => {
  const id = await save({ items: [line(), extra(100_000)], discount: 20_000, reason: "Returning patient" });
  const payment = await pay({ [id]: 200_000 });
  await pay({ [id]: 80_000 }, { method: "jazzcash", reference: "T1", actor: billing });
  await refund(payment, { [id]: 30_000 });
  await cancel(await save());
  const today = "(now() at time zone 'Asia/Karachi')::date";
  const report = await one<Record<string, unknown>>(billing, `public.collection_report($1, ${today}, ${today})`, [clinic]);
  expect(report).toMatchObject({
    received_minor: 280_000, refunded_minor: 30_000, invoice_count: 1, invoiced_minor: 280_000, discount_minor: 20_000, outstanding_minor: 30_000,
    by_method: [{ key: "cash", received_minor: 200_000, refunded_minor: 30_000 }, { key: "jazzcash", received_minor: 80_000, refunded_minor: 0 }],
    by_doctor: [{ invoiced_minor: 280_000, invoice_count: 1 }],
  });
  expect(report.by_person).toHaveLength(3);
  expect(await one(billing, `public.collection_report($1, ${today} - 1, ${today} - 1)`, [clinic])).toMatchObject({ received_minor: 0, invoice_count: 0, outstanding_minor: 30_000, by_day: [] });
  expect(await t.as(reception, "select kind, amount_minor::int as amount from public.list_payments($1, 20, 0)", [clinic])).toHaveLength(3);
});
