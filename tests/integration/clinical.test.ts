import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, secondDoctor: string, billing: string, otherOwner: string, admin: string;
let clinic: string, otherClinic: string, patient: string, otherPatient: string;

const NOTE = { note: { chief_complaint: "Fever", subjective: "3 days", objective: "Throat red", assessment: "Viral", plan: "Rest", follow_up: "1 week" }, vitals: { temperature: 101.5, pulse: 90 }, diagnoses: [{ description: "Viral pharyngitis", code: "J02.9", status: "provisional" }] };
const ITEM = { medicine: "Paracetamol", strength: "500 mg", dose: "1 tablet", frequency: "Three times a day", duration: "5 days", quantity: "15", instructions: "کھانے کے بعد" };

const one = async <T>(actor: string, sql: string, params: unknown[]): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
const start = (actor = doctor, appointment: string | null = null, patientId = patient, clinicId = clinic) => one<string>(actor, "public.start_consultation($1, $2, $3)", [clinicId, patientId, appointment]);
const save = (id: string, revision: number, content: object = NOTE, actor = doctor) => one<number>(actor, "public.save_consultation_draft($1, $2, $3, $4)", [clinic, id, revision, JSON.stringify(content)]);
const sign = (id: string, revision: number, actor = doctor) => one(actor, "public.sign_clinical_note($1, $2, $3)", [clinic, id, revision]);
const amend = (id: string, version: number, content: object, reason: string | null = "Wrong side recorded", actor = doctor) => one(actor, "public.amend_clinical_note($1, $2, $3, $4, $5)", [clinic, id, version, JSON.stringify(content), reason]);
interface Opened { revision: number; status: string; draft: typeof NOTE; versions: { version: number; content: typeof NOTE; reason: string | null; author_name: string }[]; prescriptions: { id: string; medicines: string[]; status: string }[] }
const open = (id: string, actor = doctor, clinicId = clinic) => one<Opened | null>(actor, "public.open_consultation($1, $2)", [clinicId, id]);
const signedNote = async () => { const id = await start(); await sign(id, await save(id, 1)); return id; };

const prescribe = (consultation: string, actor = doctor) => one<string>(actor, "public.create_prescription($1, $2)", [clinic, consultation]);
const saveItems = (id: string, revision: number, items: object[] = [ITEM], actor = doctor) => one<{ revision: number; warnings: { medicine: string; substance: string }[] }>(actor, "public.save_prescription_draft($1, $2, $3, 'Drink water', $4)", [clinic, id, revision, JSON.stringify(items)]);
const signRx = (id: string, revision: number, reason: string | null = null, actor = doctor) => one(actor, "public.sign_prescription($1, $2, $3, $4)", [clinic, id, revision, reason]);
const voidRx = (id: string, replace: boolean, reason = "Wrong strength", actor = doctor) => one<string | null>(actor, "public.void_prescription($1, $2, $3, $4)", [clinic, id, reason, replace]);
interface Rx { status: string; number: string | null; revision: number; items: typeof ITEM[]; issued: { doctor: { name: string; registration_number: string }; patient: { name: string }; allergy_reason: string; warnings: object[] }; replaces: { number: string } | null; replaced_by: { id: string } | null }
const openRx = (id: string, actor = doctor) => one<Rx | null>(actor, "public.open_prescription($1, $2)", [clinic, id]);
const register = (value: string | null = "PMC-1234") => t.admin("update public.doctor_profiles set registration_number = $1 where user_id = $2", [value, doctor]);
const signedRx = async () => { await register(); const id = await prescribe(await start()); await saveItems(id, 1); await signRx(id, 2); return id; };
const allergy = (substance: string) => t.as(doctor, "insert into public.allergies (clinic_id, patient_id, substance, severity) values ($1, $2, $3, 'severe')", [clinic, patient, substance]);
const queueStatus = async () => (await t.admin<{ status: string }>("select status from public.waiting_queue")).map((row) => row.status);

/** An appointment today, already at the given status. */
async function appointment(status: string, doctorId = doctor): Promise<string> {
  const [service] = await t.as<{ id: string }>(owner, "select public.save_service($1, null, $2, 20, 0, true, $3) as id", [clinic, `Visit ${randomUUID()}`, [doctorId]]);
  const [row] = await t.admin<{ id: string }>("insert into public.appointments (clinic_id, patient_id, doctor_id, service_id, starts_at, ends_at, status, idempotency_key, created_by) values ($1, $2, $3, $4, now(), now() + interval '20 minutes', $5, gen_random_uuid(), $3) returning id", [clinic, patient, doctorId, service!.id, status]);
  if (status !== "confirmed") await t.admin("insert into public.waiting_queue (clinic_id, patient_id, doctor_id, appointment_id, service_date, token_number, status, created_by) values ($1, $2, $3, $4, (now() at time zone 'Asia/Karachi')::date, 1, 'waiting', $3)", [clinic, patient, doctorId, row!.id]);
  return row!.id;
}

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, secondDoctor, billing, otherOwner, admin] = await Promise.all(
    ["owner", "r", "d", "d2", "b", "other", "admin"].map((name) => t.createUser(`${name}@example.test`)),
  ) as [string, string, string, string, string, string, string];
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
  t.secondStepDone.add(admin);
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b", true);
  for (const [user, email, role] of [[reception, "r", "receptionist"], [doctor, "d", "doctor"], [secondDoctor, "d2", "doctor"], [billing, "b", "billing_staff"]] as const) {
    await t.addMember(owner, clinic, user, `${email}@example.test`, role);
  }
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan");
  otherPatient = await t.registerPatient(otherOwner, otherClinic, "Bilal Ahmed");
});

describe("starting", () => {
  it("needs a doctor of this clinic, not only a permission", async () => {
    await expect(start(owner)).rejects.toThrow(/NOT_A_DOCTOR/);
    for (const actor of [reception, billing, otherOwner, admin]) await expect(start(actor)).rejects.toThrow(/FORBIDDEN/);
    await expect(start(doctor, null, otherPatient)).rejects.toThrow(/PATIENT_NOT_FOUND/);
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    await expect(start()).rejects.toThrow(/CLINIC_READ_ONLY/);
  });

  it("a double click starts one, and links today's checked-in appointment by itself", async () => {
    const booked = await appointment("checked_in");
    const id = await start();
    expect(await start()).toBe(id);
    expect(await start(doctor, booked)).toBe(id);
    expect(await t.admin("select appointment_id, (select status from public.appointments where id = $1) as visit from public.consultations", [booked])).toEqual([{ appointment_id: booked, visit: "in_progress" }]);
    expect(await queueStatus()).toEqual(["in_progress"]);
    await sign(id, await save(id, 1));
    expect(await t.admin("select status from public.appointments")).toEqual([{ status: "completed" }]);
    expect(await queueStatus()).toEqual(["completed"]);
  });

  it("moves a walk-in through the queue", async () => {
    await t.as(reception, "select public.add_walk_in($1, $2, $3, false)", [clinic, patient, doctor]);
    const id = await start();
    expect(await start()).toBe(id);
    expect(await queueStatus()).toEqual(["in_progress"]);
    await sign(id, await save(id, 1));
    expect(await queueStatus()).toEqual(["completed"]);
  });

  it("refuses a patient who has not arrived, and a colleague's appointment", async () => {
    await expect(start(doctor, await appointment("confirmed"))).rejects.toThrow(/NOT_CHECKED_IN/);
    await expect(start(doctor, await appointment("checked_in", secondDoctor))).rejects.toThrow(/NOT_YOUR_RECORD/);
  });
});

describe("notes", () => {
  it("keep what was typed, and refuse a save from an outdated tab", async () => {
    const id = await start();
    expect(await save(id, 1)).toBe(2);
    expect((await open(id))!.draft).toEqual(NOTE);
    // Its answer was lost, so the browser sends it again.
    expect(await save(id, 1)).toBe(2);
    await expect(save(id, 1, { note: { plan: "Old tab" }, vitals: {}, diagnoses: [] })).rejects.toThrow(/DRAFT_CHANGED/);
    await expect(sign(id, 1)).rejects.toThrow(/DRAFT_CHANGED/);
    await expect(save(id, 2, { ...NOTE, vitals: { mood: 5 } })).rejects.toThrow(/vitals_type_check/);
    expect((await open(id))!.draft).toEqual(NOTE);
  });

  it("only the treating doctor writes, signs, corrects or cancels", async () => {
    const id = await start();
    await expect(save(id, 1, NOTE, secondDoctor)).rejects.toThrow(/NOT_YOUR_RECORD/);
    await expect(save(id, 1, NOTE, reception)).rejects.toThrow(/FORBIDDEN/);
    await expect(sign(id, 1, owner)).rejects.toThrow(/NOT_A_DOCTOR/);
    await expect(sign(id, 1)).rejects.toThrow(/NOTE_EMPTY/);
    await sign(id, await save(id, 1));
    await expect(amend(id, 1, { ...NOTE, vitals: {} }, "Wrong side recorded", secondDoctor)).rejects.toThrow(/NOT_YOUR_RECORD/);
  });

  it("cannot be changed once signed, not even by the database owner", async () => {
    const id = await signedNote();
    await expect(save(id, 2)).rejects.toThrow(/RECORD_SIGNED/);
    await expect(sign(id, 2)).rejects.toThrow(/RECORD_SIGNED/);
    await expect(one(doctor, "public.cancel_consultation($1, $2, 'Started by mistake')", [clinic, id])).rejects.toThrow(/RECORD_SIGNED/);
    for (const sql of [
      "update public.clinical_notes set plan = 'x'", "delete from public.clinical_notes", "update public.consultations set status = 'open'", "delete from public.consultations",
      "update public.vitals set value = 1", "delete from public.vitals", "update public.diagnoses set description = 'xx'", "delete from public.diagnoses",
      `insert into public.vitals (clinic_id, patient_id, consultation_id, type, value) select clinic_id, patient_id, id, 'weight', 5 from public.consultations`,
      "update public.clinical_note_versions set content = '{}'", "delete from public.clinical_note_versions", "truncate public.clinical_note_versions, public.vitals",
    ]) await expect(t.admin(sql), sql).rejects.toThrow(/RECORD_SIGNED|append-only/);
  });

  it("are corrected by a new version that keeps the old one", async () => {
    const id = await signedNote();
    const fixed = { ...NOTE, vitals: { temperature: 99 }, diagnoses: [{ description: "Tonsillitis", code: "", status: "confirmed" }] };
    await expect(amend(id, 1, fixed, "no")).rejects.toThrow(/REASON_REQUIRED/);
    await expect(amend(id, 1, NOTE)).rejects.toThrow(/NOTHING_CHANGED/);
    await expect(amend(id, 1, { ...NOTE, diagnoses: [{ description: "X", status: "maybe" }] })).rejects.toThrow(/invalid note/);
    await amend(id, 1, fixed);
    await expect(amend(id, 1, { ...fixed, vitals: {} })).rejects.toThrow(/DRAFT_CHANGED/);
    const { versions } = (await open(id))!;
    expect(versions.map(({ version, content, reason }) => ({ version, content, reason }))).toEqual([{ version: 2, content: fixed, reason: "Wrong side recorded" }, { version: 1, content: NOTE, reason: null }]);
    const [visit] = await t.as(doctor, "select version, diagnoses from public.list_patient_visits($1, $2, 20, 0, null)", [clinic, patient]);
    expect(visit).toEqual({ version: 2, diagnoses: fixed.diagnoses });
  });

  it("started by mistake are cancelled with a reason, and the appointment can be used again", async () => {
    const booked = await appointment("checked_in");
    const id = await start();
    const draft = await prescribe(id);
    await expect(one(doctor, "public.cancel_consultation($1, $2, '')", [clinic, id])).rejects.toThrow(/REASON_REQUIRED/);
    await one(doctor, "public.cancel_consultation($1, $2, 'Wrong patient chosen')", [clinic, id]);
    expect(await openRx(draft)).toBeNull();
    expect(await start(doctor, booked)).not.toBe(id);
  });
});

describe("reading", () => {
  it("is open to colleagues and the owner, closed to everyone else, and recorded", async () => {
    const id = await signedNote();
    for (const actor of [secondDoctor, owner]) {
      expect((await open(id, actor))!.status).toBe("completed");
      await open(id, actor);
    }
    for (const actor of [reception, billing, otherOwner, admin]) {
      await expect(open(id, actor)).rejects.toThrow(/FORBIDDEN/);
      await expect(t.as(actor, "select * from public.list_patient_visits($1, $2, 20, 0, null)", [clinic, patient])).rejects.toThrow(/FORBIDDEN/);
      expect(await t.as(actor, "select 1 from public.consultations")).toEqual([]);
    }
    expect(await open(id, otherOwner, otherClinic)).toBeNull();
    expect(await t.admin("select actor_id, count(*)::int as n from public.data_access_logs where resource_type = 'consultation' and resource_id = $1 group by 1 order by n, actor_id = $2", [id, owner])).toEqual([{ actor_id: secondDoctor, n: 1 }, { actor_id: owner, n: 1 }]);
  });

  it("can be turned off for an owner", async () => {
    const id = await signedNote();
    const second = await t.createUser("o2@example.test");
    const member = await t.addMember(owner, clinic, second, "o2@example.test", "clinic_owner");
    await t.as(owner, "select public.set_member_permission($1, $2, 'consultations.read', 'deny')", [clinic, member]);
    await expect(open(id, second)).rejects.toThrow(/FORBIDDEN/);
  });

  it("hides prescriptions from someone who may only read notes", async () => {
    const id = await start();
    await saveItems(await prescribe(id), 1);
    expect((await open(id))!.prescriptions).toEqual([expect.objectContaining({ medicines: ["Paracetamol 500 mg"], status: "draft" })]);
    await t.as(owner, "select public.set_member_permission($1, $2, 'prescriptions.read', 'deny')", [clinic, await t.memberId(clinic, secondDoctor)]);
    expect((await open(id, secondDoctor))!.prescriptions).toEqual([]);
  });
});

describe("prescriptions", () => {
  it("need complete medicines and a registration number", async () => {
    const id = await prescribe(await start());
    await expect(signRx(id, 1)).rejects.toThrow(/PRESCRIPTION_INCOMPLETE/);
    await saveItems(id, 1, [{ medicine: "Paracetamol", dose: "1 tablet" }]);
    await expect(signRx(id, 2)).rejects.toThrow(/PRESCRIPTION_INCOMPLETE/);
    await saveItems(id, 2);
    await expect(signRx(id, 3)).rejects.toThrow(/REGISTRATION_REQUIRED/);
    await register();
    await expect(signRx(id, 2)).rejects.toThrow(/DRAFT_CHANGED/);
    await expect(signRx(id, 3, null, secondDoctor)).rejects.toThrow(/NOT_YOUR_RECORD/);
    await signRx(id, 3);
    expect(await openRx(id)).toMatchObject({ status: "signed", number: "RX-000001", items: [ITEM], issued: { doctor: { registration_number: "PMC-1234" }, patient: { name: "Ayesha Khan" }, allergy_reason: "" } });
  });

  it("keep what was printed when the patient's or doctor's details change", async () => {
    const id = await signedRx();
    await t.as(reception, "update public.patients set full_name = 'Ayesha Raza' where id = $1", [patient]);
    await register("PMC-9999");
    expect((await openRx(id))!.issued).toMatchObject({ doctor: { registration_number: "PMC-1234" }, patient: { name: "Ayesha Khan" } });
  });

  it("cannot be changed once signed, only voided", async () => {
    const id = await signedRx();
    await expect(saveItems(id, 2)).rejects.toThrow(/RECORD_SIGNED/);
    for (const sql of [
      "update public.prescriptions set advice = 'x'", "update public.prescriptions set status = 'draft'", "delete from public.prescriptions", "truncate public.prescription_items",
      "update public.prescriptions set status = 'voided', voided_at = now(), void_reason = 'because', advice = 'x'",
      "update public.prescription_items set dose = '9'", "delete from public.prescription_items",
      "insert into public.prescription_items (clinic_id, prescription_id, sort_order, medicine) select clinic_id, id, 9, 'Extra' from public.prescriptions",
    ]) await expect(t.admin(sql), sql).rejects.toThrow(/RECORD_SIGNED|append-only/);
    await expect(voidRx(id, false, "no")).rejects.toThrow(/REASON_REQUIRED/);
    await expect(voidRx(id, false, "Wrong strength", secondDoctor)).rejects.toThrow(/NOT_YOUR_RECORD/);
    expect(await voidRx(id, false)).toBeNull();
    await expect(voidRx(id, false)).rejects.toThrow(/NOT_SIGNED/);
    await expect(t.admin("update public.prescriptions set status = 'signed'")).rejects.toThrow(/RECORD_SIGNED/);
  });

  it("are replaced by a draft that starts with the same medicines", async () => {
    const id = await signedRx();
    const next = (await voidRx(id, true))!;
    expect(await openRx(next)).toMatchObject({ status: "draft", number: null, items: [ITEM], replaces: { number: "RX-000001" } });
    expect(await openRx(id)).toMatchObject({ status: "voided", replaced_by: { id: next } });
    await signRx(next, 1);
    expect((await openRx(next))!.number).toBe("RX-000002");
  });

  it("warn about a recorded allergy and keep the doctor's reason", async () => {
    await register();
    await allergy("Penicillin and sulfa drugs");
    await allergy("Amoxicillin");
    const id = await prescribe(await start());
    const names = async (revision: number, medicine: string) => (await saveItems(id, revision, [{ ...ITEM, medicine }])).warnings.map((warning) => warning.substance);
    expect(await names(1, "Paracetamol tablets")).toEqual([]);
    expect(await names(1, "Paracetamol tablets")).toEqual([]);
    expect(await names(2, "Folic acid drugs")).toEqual([]);
    expect(await names(3, "PENICILLIN V")).toEqual(["Penicillin and sulfa drugs"]);
    expect(await names(4, "Amoxycillin")).toEqual(["Amoxicillin"]);
    await expect(signRx(id, 5)).rejects.toThrow(/ALLERGY_REASON_REQUIRED/);
    await signRx(id, 5, "Tolerated it last year");
    expect((await openRx(id))!.issued).toMatchObject({ allergy_reason: "Tolerated it last year", warnings: [{ medicine: "Amoxycillin", substance: "Amoxicillin", severity: "severe" }] });
  });

  it("check allergies again on signing, and ignore ones marked as mistakes", async () => {
    await register();
    const id = await prescribe(await start());
    await saveItems(id, 1);
    await allergy("Paracetamol");
    await expect(signRx(id, 2)).rejects.toThrow(/ALLERGY_REASON_REQUIRED/);
    await t.as(doctor, "update public.allergies set status = 'entered_in_error'");
    await signRx(id, 2);
  });

  it("one draft per consultation, discarded rather than deleted", async () => {
    const visit = await start();
    const id = await prescribe(visit);
    expect(await prescribe(visit)).toBe(id);
    await one(doctor, "public.discard_prescription($1, $2)", [clinic, id]);
    expect(await openRx(id)).toBeNull();
    expect(await prescribe(visit)).not.toBe(id);
    for (const actor of [reception, billing, otherOwner, admin]) await expect(openRx(id, actor)).rejects.toThrow(/FORBIDDEN/);
  });
});

it("the medicine list and saved sets are managed by prescribers only", async () => {
  const add = (actor: string, name: string) => t.as(actor, "insert into public.medications (clinic_id, name, strength) values ($1, $2, '500 mg') returning id", [clinic, name]);
  await add(doctor, "Paracetamol");
  await expect(add(doctor, "PARACETAMOL")).rejects.toThrow(/medications_name_idx/);
  for (const actor of [reception, otherOwner]) {
    await expect(add(actor, "Other")).rejects.toThrow(/row-level security/);
    expect(await t.as(actor, "select 1 from public.medications")).toEqual([]);
  }
  const saveSet = (actor: string, items: object[]) => one(actor, "public.save_prescription_set($1, 'Flu', $2)", [clinic, JSON.stringify(items)]);
  await expect(saveSet(reception, [ITEM])).rejects.toThrow(/FORBIDDEN/);
  await expect(saveSet(doctor, [])).rejects.toThrow(/PRESCRIPTION_INCOMPLETE/);
  await saveSet(doctor, [ITEM]);
  await expect(saveSet(doctor, [ITEM])).rejects.toThrow(/NAME_TAKEN/);
  expect(await t.as(secondDoctor, "select name, items from public.prescription_templates")).toEqual([{ name: "Flu", items: [ITEM] }]);
});
