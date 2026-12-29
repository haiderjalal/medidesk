import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { EXPORT_FILES, EXPORT_KINDS } from "@/features/dataExport/exportFiles";

import { TestDatabase } from "../support/database";

interface Row { at: string; id: string; cells: (string | number | boolean | null)[] }

let t: TestDatabase;
let owner: string, doctor: string, otherOwner: string;
let clinic: string, otherClinic: string, patient: string;

const open = async (user = owner, target = clinic): Promise<string> =>
  (await t.service("select public.start_clinic_export($1, $2) as id", [target, user]))[0]!.id as string;
const read = async (user: string, exportId: string, kind: string, after: Row | null = null, target = clinic): Promise<Row[]> =>
  (await t.as<{ rows: Row[] }>(user, "select public.read_clinic_export($1, $2, $3, $4, $5) as rows", [target, exportId, kind, after?.at ?? null, after?.id ?? null]))[0]!.rows;
/** The first row, by heading. */
const record = async (kind: keyof typeof EXPORT_FILES, index = 0): Promise<Record<string, unknown>> => {
  const row = (await read(owner, await open(), kind))[index]!;
  return Object.fromEntries(EXPORT_FILES[kind].headings.map((heading, position) => [heading, row.cells[position]]));
};

beforeAll(async () => {
  t = await TestDatabase.create();
  owner = await t.createUser("owner@example.test");
  doctor = await t.createUser("doctor@example.test");
  otherOwner = await t.createUser("other@example.test");
  clinic = await t.createClinic(owner, "export-a", true);
  otherClinic = await t.createClinic(otherOwner, "export-b", true);
  await t.addMember(owner, clinic, doctor, "doctor@example.test", "doctor");
  patient = await t.registerPatient(owner, clinic, "Fatima نور", "+923001234567", "3520112345671");
  const add = (table: string, columns: string, values: string) =>
    t.as(owner, `insert into public.${table} (clinic_id, patient_id, ${columns}) values ($1, $2, ${values})`, [clinic, patient]);
  await add("patient_contacts", "name, relationship, phone_e164", "'Contact', 'Mother', '+923001234568'");
  await add("patient_consents", "type, version, given, method", "'treatment', '1', true, 'verbal'");
  await add("patient_medical_history", "category, description", "'condition', 'Asthma'");
  await add("allergies", "substance, severity", "'Penicillin', 'severe'");
  await add("patient_medications", "name", "'Metformin'");
  await t.admin("insert into public.documents (clinic_id, patient_id, title, category, file_name, mime_type, size_bytes, checksum, uploaded_by, uploaded_at) values ($1, $2, 'Scan', 'other', 'a.pdf', 'application/pdf', 10, repeat('a', 64), $3, now())", [clinic, patient, owner]);
  const [service] = await t.as<{ id: string }>(owner, "select public.save_service($1, null, 'Visit', 20, 100000, true, $2) as id", [clinic, [owner]]);
  await t.as(owner, "select public.set_doctor_hours($1, $2, $3)", [clinic, owner, JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "00:00", end: "24:00" })))]);
  await t.as(owner, "select public.book_appointment($1, $2, $3, $4, now() + interval '1 day', null, gen_random_uuid())", [clinic, patient, owner, service!.id]);
  await t.as(owner, "select public.add_walk_in($1, $2, $3, false)", [clinic, patient, owner]);
  const questions = JSON.stringify([{ id: "q1", label: "Do you smoke?", type: "yes_no", required: false, options: [] }]);
  const [visit] = await t.as<{ id: string }>(owner, "select public.start_consultation($1, $2, null) as id", [clinic, patient]);
  const content = { note: { plan: "Rest" }, procedures: [{ name: "ECG", site: "Chest" }], vitals: { pulse: 70 }, diagnoses: [{ description: "Asthma", code: "J45", status: "confirmed" }] };
  await t.as(owner, "select public.save_consultation_draft($1, $2, 1, $3)", [clinic, visit!.id, JSON.stringify(content)]);
  await t.as(owner, "select public.sign_clinical_note($1, $2, 2)", [clinic, visit!.id]);
  await t.as(owner, "select public.amend_clinical_note($1, $2, 1, $3, 'Wrong advice')", [clinic, visit!.id, JSON.stringify({ ...content, note: { plan: "Exercise" } })]);
  await t.admin("update public.doctor_profiles set registration_number = '12345-P' where user_id = $1", [owner]);
  const [drug] = await t.as<{ id: string }>(owner, "select public.create_prescription($1, $2) as id", [clinic, visit!.id]);
  await t.as(owner, "select public.save_prescription_draft($1, $2, 1, 'Drink water', $3)", [clinic, drug!.id, JSON.stringify(["Paracetamol", "Cetirizine"].map((medicine) => ({ medicine, dose: "1 tablet", frequency: "Twice a day", duration: "5 days" })))]);
  await t.as(owner, "select public.sign_prescription($1, $2, 2, null)", [clinic, drug!.id]);
  const draft = await t.as<{ id: string }>(owner, "select public.start_consultation($1, $2, null) as id", [clinic, patient]);
  await t.as(owner, "select public.save_consultation_draft($1, $2, 1, $3)", [clinic, draft[0]!.id, JSON.stringify({ ...content, note: { plan: "Unsigned draft" } })]);
  const [bill, receipt] = [randomUUID(), randomUUID()];
  const items = JSON.stringify([{ service_id: null, description: "Visit", quantity: 2, unit_price_minor: 100050 }]);
  await t.as(owner, "select public.save_invoice($1, $2, 0, $3, null, null, $4, 0, '', '', true)", [clinic, bill, patient, items]);
  await t.as(owner, "select public.save_invoice($1, gen_random_uuid(), 0, $2, null, null, $3, 0, '', '', false)", [clinic, patient, items]);
  await t.as(owner, "select public.record_payment($1, $2, $3, 'cash', '', $4)", [clinic, receipt, patient, JSON.stringify([{ invoice_id: bill, amount_minor: 50000 }])]);
  await t.as(owner, "select public.record_refund($1, gen_random_uuid(), $2, 'cash', '', 'Overpaid', $3)", [clinic, receipt, JSON.stringify([{ invoice_id: bill, amount_minor: 10000 }])]);
  await t.as(owner, "select public.save_intake_form($1, null, 'First visit', $2)", [clinic, questions]);
  await t.admin(`insert into public.intake_responses (clinic_id, patient_id, form_version_id, status, answers, sent_by, submitted_by, submitted_at)
    select clinic_id, $2, id, 'submitted', '{"q1":"no"}', $3, $3, now() from public.intake_form_versions where clinic_id = $1`, [clinic, patient, owner]);
});

describe("clinic export", () => {
  it.each(EXPORT_KINDS)("%s: has rows, and a cell under every heading", async (kind) => {
    const rows = await read(owner, await open(), kind);
    expect(rows.length).toBeGreaterThan(0);
    for (const { cells } of rows) expect(cells).toHaveLength(EXPORT_FILES[kind].headings.length);
  });

  it("writes medical details in words", async () => {
    expect(await record("patients")).toMatchObject({ Patient: "Fatima نور", Phone: "+923001234567", "ID numbers": "cnic: 3520112345671" });
    expect(await record("signed-notes")).toMatchObject({ Version: 1, Plan: "Rest", Diagnoses: "Asthma (J45) [confirmed]", Vitals: "pulse: 70", Procedures: expect.stringContaining("ECG, Chest") });
    expect(await record("signed-notes", 1)).toMatchObject({ Version: 2, Plan: "Exercise", "Reason for correction": "Wrong advice" });
    expect(await record("intake-answers")).toMatchObject({ Form: "First visit", Answers: "Do you smoke?: no" });
  });

  it("writes money in rupees, with refunds below zero", async () => {
    expect(await record("invoices")).toMatchObject({ "Total (PKR)": "2001.00" });
    expect(await record("payments")).toMatchObject({ Kind: "payment", "Amount (PKR)": "500.00" });
    expect(await record("payments", 1)).toMatchObject({ Kind: "refund", "Amount (PKR)": "-100.00", "Reason for refund": "Overpaid" });
  });

  it("leaves out drafts", async () => {
    const id = await open();
    expect(await read(owner, id, "invoices")).toHaveLength(1);
    expect(await read(owner, id, "signed-notes")).toHaveLength(2);
    expect(await read(owner, id, "prescriptions")).toHaveLength(2);
    expect(await read(owner, id, "visits")).toHaveLength(2);
  });

  it("reads every row once across pages", async () => {
    await t.admin("insert into public.patients (clinic_id, patient_number, full_name, gender, created_by) select $1, 'X-' || n, 'Page ' || n, 'unknown', $2 from generate_series(1, 2100) n", [otherClinic, otherOwner]);
    const id = await open(otherOwner, otherClinic);
    const seen: string[] = [];
    let page = await read(otherOwner, id, "patients", null, otherClinic);
    while (page.length > 0) {
      seen.push(...page.map((row) => row.id));
      page = await read(otherOwner, id, "patients", page.at(-1)!, otherClinic);
    }
    expect(seen).toHaveLength(2100);
    expect(new Set(seen).size).toBe(2100);
  });

  it("is only for the owner who gave the password", async () => {
    const id = await open();
    await expect(open(doctor)).rejects.toThrow("FORBIDDEN");
    await expect(read(doctor, id, "patients")).rejects.toThrow("FORBIDDEN");
    await expect(read(otherOwner, id, "patients")).rejects.toThrow("FORBIDDEN");
    await expect(read(otherOwner, id, "patients", null, otherClinic)).rejects.toThrow("EXPORT_EXPIRED");
    // Signed in, but no password given: the session alone opens nothing.
    await expect(t.as(owner, "select public.start_clinic_export($1, $2)", [clinic, owner])).rejects.toThrow(/permission denied/);
    await expect(read(owner, randomUUID(), "patients")).rejects.toThrow("EXPORT_EXPIRED");
    await expect(read(owner, id, "audit_logs")).rejects.toThrow("EXPORT_NOT_FOUND");
  });

  it("closes after ten minutes, but lets a running download finish", async () => {
    const id = await open();
    const [first] = await read(owner, id, "patients");
    await t.admin("update public.clinic_exports set created_at = now() - interval '11 minutes', expires_at = now() - interval '1 minute' where id = $1", [id]);
    await expect(read(owner, id, "patients")).rejects.toThrow("EXPORT_EXPIRED");
    expect(await read(owner, id, "patients", first)).toEqual([]);
    await t.admin("update public.clinic_exports set created_at = now() - interval '21 minutes', expires_at = now() - interval '11 minutes' where id = $1", [id]);
    await expect(read(owner, id, "patients", first)).rejects.toThrow("EXPORT_EXPIRED");
  });

  it("logs each export and each file", async () => {
    const id = await open();
    await read(owner, id, "allergies");
    const rows = await t.admin("select actor_id, action, metadata from public.audit_logs where resource_id = $1 order by created_at, action desc", [id]);
    expect(rows).toEqual([
      { actor_id: owner, action: "clinic.export_started", metadata: {} },
      { actor_id: owner, action: "clinic.export_downloaded", metadata: { file: "allergies" } },
    ]);
  });

  it("still works once the subscription has ended", async () => {
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day' where clinic_id = $1", [clinic]);
    expect(await t.can(owner, clinic, "patients.create")).toBe(false);
    expect(await read(owner, await open(), "patients")).toHaveLength(1);
  });
});
