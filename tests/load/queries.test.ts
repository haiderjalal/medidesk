import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

const OTHER_CLINICS = 20;
const PATIENTS_PER_CLINIC = 4_000;
const PATIENTS = 20_000;
const APPOINTMENTS = 120_000;
const INVOICES = 100_000;
const RUNS = 15;
/** Generous, because this is one in-process database without the network. It catches queries that read whole tables. */
const P95_LIMIT_MS = 150;
/** These look at every one of the clinic's 100,000 invoices, about ten years of a busy clinic. */
const WHOLE_TABLE_LIMIT_MS = 300;
const WHOLE_TABLE = new Set(["invoices, unpaid", "invoices, search by name"]);

let t: TestDatabase;
let owner: string, clinic: string, patient: string, doctor: string, service: string;
const results: Record<string, unknown>[] = [];

const percentile = (sorted: number[], share: number) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * share) - 1)]!;

async function addPatients(clinicId: string, count: number, createdBy: string): Promise<void> {
  await t.admin(
    `insert into public.patients (clinic_id, patient_number, full_name, gender, phone_e164, created_by, created_at)
     select $1, 'P-' || lpad(n::text, 6, '0'),
       (array['Ayesha','Bilal','Danish','Erum','Farah','Ghazi','Hina','Imran','Javeria','Kamran'])[1 + n % 10] || ' ' ||
       (array['Khan','Ahmed','Malik','Sheikh','Butt','Qureshi','Raza'])[1 + n % 7] || ' ' || substr(md5(n::text), 1, 5),
       'unknown', '+92300' || lpad(n::text, 7, '0'), $3, now() - n * interval '1 hour'
     from generate_series(1, $2::int) n`,
    [clinicId, count, createdBy],
  );
}

/** Twenty-minute appointments back to back, from 400 days ago to about 100 days ahead, for five doctors. */
async function addAppointments(clinicId: string, doctors: string[], serviceId: string, count: number, createdBy: string): Promise<void> {
  await t.admin(
    `insert into public.appointments (clinic_id, patient_id, doctor_id, service_id, starts_at, ends_at, status, idempotency_key, created_by)
     select $1, p.ids[1 + (n * 7) % cardinality(p.ids)], ($2::uuid[])[1 + n % cardinality($2::uuid[])], $3, s.at, s.at + interval '15 minutes',
       case when s.at < now() then 'completed' else 'confirmed' end, gen_random_uuid(), $5
     from generate_series(0, $4::int - 1) n
     cross join (select array_agg(id) as ids from public.patients where clinic_id = $1) p
     cross join lateral (select date_trunc('day', now()) - interval '400 days' + (n / cardinality($2::uuid[])) * interval '30 minutes' as at) s`,
    [clinicId, doctors, serviceId, count, createdBy],
  );
}

/** One invoice an hour or more for years. One in seven is unpaid, and the rest have one payment. */
async function addInvoices(clinicId: string, doctorId: string, count: number, createdBy: string): Promise<void> {
  await t.admin(
    `insert into public.invoices (id, clinic_id, patient_id, doctor_id, status, number, subtotal_minor, total_minor, issued, issued_at, issued_by, created_by, created_at)
     select gen_random_uuid(), $1, p.ids[1 + (n * 7) % cardinality(p.ids)], $2, 'issued', 'INV-' || lpad(n::text, 6, '0'), 200000, 200000, '{}', s.at, $4, $4, s.at
     from generate_series(1, $3::int) n cross join (select array_agg(id) as ids from public.patients where clinic_id = $1) p
     cross join lateral (select now() - n * interval '5 minutes' as at) s`, [clinicId, doctorId, count, createdBy]);
  await t.admin(
    `insert into public.payments (id, clinic_id, patient_id, number, amount_minor, method, issued, received_by, received_at)
     select id, clinic_id, patient_id, 'RCT-' || number, total_minor, 'cash', '{}', issued_by, issued_at from public.invoices where clinic_id = $1 and right(number, 6)::int % 7 <> 0`, [clinicId]);
  await t.admin("insert into public.payment_allocations (clinic_id, patient_id, payment_id, invoice_id, amount_minor) select clinic_id, patient_id, id, id, amount_minor from public.payments where clinic_id = $1", [clinicId]);
  await t.admin("insert into public.financial_transactions (clinic_id, patient_id, kind, amount_minor, invoice_id, actor_id) select clinic_id, patient_id, 'invoice_issued', total_minor, id, issued_by from public.invoices where clinic_id = $1", [clinicId]);
  await t.admin("insert into public.financial_transactions (clinic_id, patient_id, kind, amount_minor, payment_id, actor_id) select clinic_id, patient_id, 'payment', -amount_minor, id, received_by from public.payments where clinic_id = $1", [clinicId]);
}

beforeAll(async () => {
  t = await TestDatabase.create();
  owner = await t.createUser("owner@example.test");
  clinic = await t.createClinic(owner, "big-clinic", true);
  const doctors = [owner];
  for (let n = 0; n < 4; n += 1) {
    const id = await t.createUser(`doctor${n}@example.test`);
    await t.addMember(owner, clinic, id, `doctor${n}@example.test`, "doctor");
    doctors.push(id);
  }
  doctor = doctors[1]!;
  const [saved] = await t.as<{ id: string }>(owner, "select public.save_service($1, null, 'Consultation', 10, 150000, true, $2) as id", [clinic, doctors]);
  service = saved!.id;
  await t.as(owner, "select public.set_doctor_hours($1, $2, $3)", [clinic, doctor, JSON.stringify([1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: "09:00", end: "17:00" })))]);
  // The rows are made up and valid, so per-row triggers and foreign keys are skipped while filling. Constraints still apply.
  await t.admin("set session_replication_role = replica");
  await addPatients(clinic, PATIENTS, owner);
  await addAppointments(clinic, doctors, service, APPOINTMENTS, owner);
  await addInvoices(clinic, doctor, INVOICES, owner);
  for (let n = 0; n < OTHER_CLINICS; n += 1) {
    const other = await t.createUser(`other${n}@example.test`);
    const otherClinic = await t.createClinic(other, `other-${n}`, true);
    await addPatients(otherClinic, PATIENTS_PER_CLINIC, other);
    await addAppointments(otherClinic, [other], service, PATIENTS_PER_CLINIC, other);
  }
  [patient] = (await t.admin<{ id: string }>("select id from public.patients where clinic_id = $1 and patient_number = 'P-000100'", [clinic])).map(({ id }) => id) as [string];
  await t.admin(
    `insert into public.documents (clinic_id, patient_id, title, category, file_name, mime_type, size_bytes, checksum, uploaded_by, uploaded_at)
     select $1, p.id, 'Report', 'other', 'a.pdf', 'application/pdf', 100, repeat('a', 64), $2, now() from public.patients p, generate_series(1, 2) where p.clinic_id = $1`, [clinic, owner]);
  await t.admin(
    `insert into public.waiting_queue (clinic_id, patient_id, doctor_id, service_date, token_number, status, created_by)
     select $1, id, $2, current_date - (row_number() over () / 100)::int, 1 + (row_number() over () % 100)::int, 'completed', $3 from public.patients where clinic_id = $1`, [clinic, doctor, owner]);
  await t.admin("set session_replication_role = origin");
  await t.db.exec("analyze");
}, 180_000);

afterAll(() => {
  console.table(results);
});

async function measure(name: string, sql: string, params: () => unknown[]): Promise<number> {
  await t.as(owner, sql, params());
  const times: number[] = [];
  let rows = 0;
  for (let run = 0; run < RUNS; run += 1) {
    const values = params();
    const start = performance.now();
    rows = (await t.as(owner, sql, values)).length;
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const p95 = percentile(times, 0.95);
  results.push({ query: name, rows, p50: Number(percentile(times, 0.5).toFixed(1)), p95: Number(p95.toFixed(1)) });
  return p95;
}

/** The app sends exact moments. Comparing with a date instead would stop PostgreSQL using the index. */
const fromToday = (days: number) => new Date(Math.floor(Date.now() / 86_400_000 + days) * 86_400_000).toISOString();

const SEARCH = "select * from public.search_patients($1, $2, 'active', 20, $3)";
const LIST = "from public.appointments a join public.patients p on p.clinic_id = a.clinic_id and p.id = a.patient_id where a.clinic_id = $1";

const INVOICE_LIST = "select * from public.list_invoices($1, $2, $3, $4, null, 20, 0)";

const QUERIES: [name: string, sql: string, params: () => unknown[]][] = [
  ["patients, first page", SEARCH, () => [clinic, "", 0]],
  ["patients, page 500", SEARCH, () => [clinic, "", 9_980]],
  ["search, common name", SEARCH, () => [clinic, "khan", 0]],
  ["search, full name", SEARCH, () => [clinic, "ayesha malik", 0]],
  ["search, no match", SEARCH, () => [clinic, "zzzyx", 0]],
  ["search, part of a phone", SEARCH, () => [clinic, "0300 0001234", 0]],
  ["search, patient number", SEARCH, () => [clinic, "P-000100", 0]],
  ["one patient", "select * from public.patients where clinic_id = $1 and id = $2", () => [clinic, patient]],
  ["appointments, one day", `select a.id, p.full_name ${LIST} and a.starts_at >= $2 and a.starts_at < $3 order by a.starts_at, a.id`, () => [clinic, fromToday(0), fromToday(1)]],
  ["appointments, one week", `select a.id, p.full_name ${LIST} and a.starts_at >= $2 and a.starts_at < $3 order by a.starts_at, a.id limit 1000`, () => [clinic, fromToday(0), fromToday(7)]],
  ["appointments of a patient", "select id, count(*) over () from public.appointments where clinic_id = $1 and patient_id = $2 order by starts_at desc, id limit 20", () => [clinic, patient]],
  ["documents of a patient", "select id, count(*) over () from public.documents where clinic_id = $1 and patient_id = $2 and not archived order by created_at desc, id limit 20", () => [clinic, patient]],
  ["waiting room today", "select q.id, p.full_name from public.waiting_queue q join public.patients p on p.clinic_id = q.clinic_id and p.id = q.patient_id where q.clinic_id = $1 and q.service_date = current_date", () => [clinic]],
  ["free times, one week", "select * from public.get_open_slots($1, $2, $3, (current_date + 1), 7, null)", () => [clinic, doctor, service]],
  ["invoices, first page", INVOICE_LIST, () => [clinic, "all", "", null]],
  ["invoices, unpaid", INVOICE_LIST, () => [clinic, "unpaid", "", null]],
  ["invoices, search by name", INVOICE_LIST, () => [clinic, "all", "ayesha malik", null]],
  ["invoices of a patient", INVOICE_LIST, () => [clinic, "all", "", patient]],
  ["payments, first page", "select * from public.list_payments($1, 20, 0)", () => [clinic]],
  ["what a patient owes", "select public.get_patient_balance($1, $2)", () => [clinic, patient]],
  ["collection report, today", "select public.collection_report($1, current_date, current_date)", () => [clinic]],
  ["collection report, one month", "select public.collection_report($1, current_date - 30, current_date)", () => [clinic]],
  ["activity report, one month", "select public.activity_report($1, current_date - 30, current_date)", () => [clinic]],
  ["unpaid report", "select * from public.unpaid_report($1, 20, 0)", () => [clinic]],
  ["possible duplicates", "select * from public.find_duplicate_patients($1, 'Ayesha Malik', '+923000001234', null)", () => [clinic]],
];

describe(`${(PATIENTS + OTHER_CLINICS * PATIENTS_PER_CLINIC).toLocaleString()} patients and ${(APPOINTMENTS + OTHER_CLINICS * PATIENTS_PER_CLINIC).toLocaleString()} appointments`, () => {
  it.each(QUERIES)("%s stays fast", async (name, sql, params) => {
    expect(await measure(name, sql, params)).toBeLessThan(WHOLE_TABLE.has(name) ? WHOLE_TABLE_LIMIT_MS : P95_LIMIT_MS);
  });

  it("exports every appointment, page after page", async () => {
    const [opened] = await t.service("select public.start_clinic_export($1, $2) as id", [clinic, owner]);
    const times: number[] = [];
    let last: { at: string; id: string } | undefined;
    let total = 0;
    while (true) {
      const start = performance.now();
      const [answer] = await t.as<{ rows: { at: string; id: string }[] }>(owner, "select public.read_clinic_export($1, $2, 'appointments', $3, $4) as rows", [clinic, opened!.id, last?.at ?? null, last?.id ?? null]);
      times.push(performance.now() - start);
      if (answer!.rows.length === 0) break;
      total += answer!.rows.length;
      last = answer!.rows.at(-1);
    }
    expect(total).toBe(APPOINTMENTS);
    const seconds = times.reduce((sum, time) => sum + time, 0) / 1000;
    times.sort((a, b) => a - b);
    results.push({ query: `export, all pages in ${seconds.toFixed(1)} s`, rows: total, p50: Number(percentile(times, 0.5).toFixed(1)), p95: Number(percentile(times, 0.95).toFixed(1)) });
    // A page must stay far below the ten seconds after which the app gives up, and the file below Vercel's five minutes.
    expect(percentile(times, 0.95)).toBeLessThan(1_000);
    expect(seconds).toBeLessThan(120);
  });

  it("limits stay fast", async () => {
    const start = performance.now();
    for (let run = 0; run < 50; run += 1) await t.service("select public.consume_rate_limit($1, 1000, 60)", [randomUUID()]);
    expect((performance.now() - start) / 50).toBeLessThan(P95_LIMIT_MS);
  });
});
