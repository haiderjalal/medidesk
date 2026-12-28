import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, doctor: string, billing: string, reception: string, otherOwner: string;
let clinic: string, patients: string[], today: string;

const one = async <T>(actor: string, sql: string, params: unknown[]): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
const report = <T>(name: string, actor = owner, from = today, to = today) => one<T>(actor, `public.${name}($1, $2, $3)`, [clinic, from, to]);

beforeAll(async () => {
  t = await TestDatabase.create();
  [owner, doctor, billing, reception, otherOwner] = await Promise.all(["owner", "d", "b", "r", "other"].map((name) => t.createUser(`${name}@example.test`))) as [string, string, string, string, string];
  clinic = await t.createClinic(owner, "clinic-a");
  await t.createClinic(otherOwner, "clinic-b");
  for (const [user, email, role] of [[doctor, "d", "doctor"], [billing, "b", "billing_staff"], [reception, "r", "receptionist"]] as const) await t.addMember(owner, clinic, user, `${email}@example.test`, role);
  await t.admin("update public.profiles set full_name = 'Dr Sana' where id = $1", [doctor]);
  today = (await t.admin<{ day: string }>("select (now() at time zone 'Asia/Karachi')::date::text as day"))[0]!.day;
  patients = [];
  for (const name of ["Ayesha", "Bilal", "Careem"]) patients.push(await t.registerPatient(reception, clinic, name, "+923001234567"));
  const service = await one<string>(owner, "public.save_service($1, null, 'Check-up', 20, 100000, true, $2)", [clinic, [doctor]]);
  for (const [index, status] of ["completed", "no_show", "cancelled"].entries()) {
    await t.admin("insert into public.appointments (clinic_id, patient_id, doctor_id, service_id, starts_at, ends_at, status, idempotency_key, created_by) values ($1, $2, $3, $4, $5::date::timestamp at time zone 'Asia/Karachi', ($5::date + time '00:20') at time zone 'Asia/Karachi', $6, gen_random_uuid(), $3)", [clinic, patients[index], doctor, service, today, status]);
  }
  await one(reception, "public.add_walk_in($1, $2, $3, false)", [clinic, patients[2], doctor]);
  for (const [patient, description] of [[patients[0], "Flu"], [patients[1], " flu "], [patients[2], "Asthma"]] as const) {
    const visit = await one<string>(doctor, "public.start_consultation($1, $2, null)", [clinic, patient]);
    await one(doctor, "public.save_consultation_draft($1, $2, 1, $3)", [clinic, visit, JSON.stringify({ note: {}, vitals: {}, diagnoses: [{ description, status: "confirmed" }, { description: "Cancer", status: "ruled_out" }], procedures: [{ name: "Dressing" }] })]);
    await one(doctor, "public.sign_clinical_note($1, $2, 2)", [clinic, visit]);
  }
  for (const [patient, price] of [[patients[0], 100000], [patients[1], 50000]] as const) {
    const invoice = randomUUID();
    const items = JSON.stringify([{ service_id: null, description: "Dressing kit", quantity: 2, unit_price_minor: price }]);
    await one(reception, "public.save_invoice($1, $2, 0, $3, null, null, $4, 0, '', '', true)", [clinic, invoice, patient, items]);
    await one(reception, "public.record_payment($1, gen_random_uuid(), $2, 'cash', '', $3)", [clinic, patient, JSON.stringify([{ invoice_id: invoice, amount_minor: 100000 }])]);
  }
});

describe("reports", () => {
  it("count visits, walk-ins, services and new patients on the clinic's own days", async () => {
    const found = await report<Record<string, unknown>>("activity_report");
    expect(found).toMatchObject({
      booked: 3, walk_ins: 1, completed: 2, cancelled: 1, no_show: 1, new_patients: 3,
      by_doctor: [{ key: "Dr Sana", booked: 3, walk_ins: 1, completed: 2, cancelled: 1, no_show: 1 }],
      by_service: [{ key: "Check-up", booked: 3, completed: 1 }],
      by_weekday: [{ visits: 2 }],
      charged: [{ key: "Other items", quantity: 4, total_minor: 300000 }],
    });
    expect(await report("activity_report", owner, "2020-01-01", "2020-01-02")).toMatchObject({ booked: 0, new_patients: 0, by_doctor: [], charged: [] });
  });

  it("list only patients who still owe, with the oldest unpaid invoice", async () => {
    const rows = await t.as(billing, "select patient_name, owed_minor::int, oldest_unpaid is not null as dated, total::int, total_owed_minor::int from public.unpaid_report($1, 20, 0)", [clinic]);
    expect(rows).toEqual([{ patient_name: "Ayesha", owed_minor: 100000, dated: true, total: 1, total_owed_minor: 100000 }]);
  });

  it("count diagnoses and procedures however they were typed, without those ruled out or any patient", async () => {
    const found = await report<Record<string, unknown>>("clinical_report");
    expect(found).toMatchObject({ signed_visits: 3, patients: 3, by_doctor: [{ key: "Dr Sana", visits: 3 }], diagnoses: [{ visits: 2 }, { key: "Asthma", visits: 1 }], procedures: [{ key: "Dressing", visits: 3 }] });
    expect(JSON.stringify(found)).not.toMatch(/Cancer|Ayesha|Bilal/);
  });

  it("are for people with the right permissions, in this clinic, for up to a year", async () => {
    for (const name of ["activity_report", "clinical_report"]) {
      await expect(report(name, reception)).rejects.toThrow(/FORBIDDEN/);
      await expect(report(name, otherOwner)).rejects.toThrow(/FORBIDDEN/);
      await expect(report(name, owner, "2024-01-01", "2026-01-01")).rejects.toThrow(/invalid period/);
    }
    await expect(report("clinical_report", billing)).rejects.toThrow(/FORBIDDEN/);
    for (const actor of [reception, otherOwner]) await expect(t.as(actor, "select * from public.unpaid_report($1, 20, 0)", [clinic])).rejects.toThrow(/FORBIDDEN/);
  });
});
