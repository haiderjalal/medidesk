import { createHash, randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, billing: string, otherOwner: string, parent: string, stranger: string;
let clinic: string, otherClinic: string, patient: string, sibling: string, account: string, siblingAccount: string, form: string;

const QUESTIONS = [
  { id: "q1", label: "What brings you in?", type: "long", required: true, options: [] },
  { id: "q2", label: "Do you smoke?", type: "yes_no", required: false, options: [] },
  { id: "q3", label: "Blood group", type: "choice", required: false, options: ["A", "B", "O", "AB"] },
];
const one = async <T>(actor: string, sql: string, params: unknown[] = []): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
const save = (questions: object = QUESTIONS, id: string | null = null, actor = doctor, name = "First visit") => one<string>(actor, "public.save_intake_form($1, $2, $3, $4)", [clinic, id, name, JSON.stringify(questions)]);
const send = (actor = reception, patientId = patient) => one<string>(actor, "public.send_intake_form($1, $2, $3)", [clinic, patientId, form]);
const submit = (id: string, answers: object = { q1: "Cough", q2: "no", q3: "O" }, actor = parent, accountId = account) => one(actor, "public.submit_my_intake_form($1, $2, $3)", [accountId, id, JSON.stringify(answers)]);
const open = (id: string, actor = doctor, clinicId = clinic) => one<{ answers: object; questions: object[]; status: string } | null>(actor, "public.open_intake_response($1, $2)", [clinicId, id]);
const openMine = (id: string, actor = parent, accountId = account) => one<{ answers: object | null; questions: object[] } | null>(actor, "public.open_my_intake_form($1, $2)", [accountId, id]);

async function joinPortal(patientId: string, user: string): Promise<string> {
  const token = randomUUID();
  await one(reception, "public.create_portal_invitation($1, $2, 'self', $3)", [clinic, patientId, createHash("sha256").update(token).digest("hex")]);
  return one<string>(user, "public.accept_portal_invitation($1, null, '+923001234567')", [token]);
}

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, billing, otherOwner, parent, stranger] = await Promise.all(["owner", "r", "d", "b", "other", "parent", "stranger"].map((name) => t.createUser(`${name}@example.test`))) as [string, string, string, string, string, string, string];
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b", true);
  for (const [user, email, role] of [[reception, "r", "receptionist"], [doctor, "d", "doctor"], [billing, "b", "billing_staff"]] as const) await t.addMember(owner, clinic, user, `${email}@example.test`, role);
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan", "+923001234567");
  sibling = await t.registerPatient(reception, clinic, "Usman Khan", "+923001234567");
  account = await joinPortal(patient, parent);
  siblingAccount = await joinPortal(sibling, stranger);
  form = await save();
});

describe("forms", () => {
  it("are managed with the template permission, in one's own clinic", async () => {
    for (const actor of [reception, billing, otherOwner, parent]) await expect(save(QUESTIONS, null, actor, "Other")).rejects.toThrow(/FORBIDDEN/);
    await expect(save()).rejects.toThrow(/NAME_TAKEN/);
  });

  it.each([
    ["no questions", []],
    ["an unknown type", [{ ...QUESTIONS[0], type: "file" }]],
    ["a missing label", [{ ...QUESTIONS[0], label: undefined }]],
    ["one option", [{ ...QUESTIONS[2], options: ["A"] }]],
    ["repeated questions", [QUESTIONS[0], QUESTIONS[0]]],
  ])("refuse %s", async (_name, questions) => {
    await expect(save(questions, null, doctor, "Broken")).rejects.toThrow(/invalid|repeated/);
  });

  it("keep the questions a patient was given when the form changes later", async () => {
    const response = await send();
    await save([QUESTIONS[1]!], form);
    expect((await openMine(response))!.questions).toHaveLength(3);
    await submit(response);
    expect((await open(response))!.questions).toHaveLength(3);
    expect((await openMine(await send()))!.questions).toHaveLength(1);
    await expect(t.admin("update public.intake_form_versions set name = 'X'")).rejects.toThrow();
  });
});

describe("answers", () => {
  it("are sent once, cannot be changed, and touch nothing in the medical record", async () => {
    const response = await send();
    await submit(response, { q1: " Cough ", q2: "", extra: "ignored" });
    expect((await openMine(response))!.answers).toEqual({ q1: "Cough" });
    await expect(submit(response)).rejects.toThrow(/INTAKE_NOT_OPEN/);
    await expect(t.admin("update public.intake_responses set answers = '{}'")).rejects.toThrow(/cannot be changed/);
    for (const table of ["patient_medical_history", "allergies", "consultations"]) expect(await t.admin(`select 1 from public.${table}`), table).toEqual([]);
  });

  it.each([["a missing required answer", { q2: "yes" }], ["an answer that was not offered", { q1: "Cough", q3: "Z" }], ["neither yes nor no", { q1: "Cough", q2: "maybe" }], ["too much text", { q1: "x".repeat(2001) }]])("refuse %s", async (_name, answers) => {
    await expect(submit(await send(), answers)).rejects.toThrow(/INTAKE_INCOMPLETE/);
  });

  it("are read by clinicians only, and each reading is recorded", async () => {
    const response = await send();
    expect(await open(response)).toBeNull();
    await submit(response);
    for (const actor of [reception, billing, otherOwner, parent]) await expect(open(response, actor)).rejects.toThrow(/FORBIDDEN/);
    expect(await open(response, otherOwner, otherClinic)).toBeNull();
    expect(await open(response)).toMatchObject({ answers: { q1: "Cough" }, status: "submitted" });
    expect(await t.admin("select actor_id, resource_id from public.data_access_logs where resource_type = 'intake_form'")).toEqual([{ actor_id: doctor, resource_id: response }]);
    expect(await t.as(reception, "select name, status from public.list_intake_responses($1, $2)", [clinic, patient])).toEqual([{ name: "First visit", status: "submitted" }]);
    await expect(one(reception, "public.review_intake_response($1, $2)", [clinic, response])).rejects.toThrow(/FORBIDDEN/);
    await one(doctor, "public.review_intake_response($1, $2)", [clinic, response]);
    expect(await open(response)).toMatchObject({ status: "reviewed" });
  });

  it("belong to one patient", async () => {
    const response = await send();
    expect(await openMine(response, stranger, siblingAccount)).toBeNull();
    await expect(submit(response, { q1: "X" }, stranger, siblingAccount)).rejects.toThrow(/INTAKE_NOT_OPEN/);
    await expect(submit(response, { q1: "X" }, stranger, account)).rejects.toThrow(/FORBIDDEN/);
    expect(await t.as(stranger, "select id from public.list_my_intake_forms($1)", [siblingAccount])).toEqual([]);
  });
});

describe("sending", () => {
  it("is for staff who may change patients, one open copy at a time, and can be withdrawn", async () => {
    for (const actor of [billing, otherOwner, parent]) await expect(send(actor)).rejects.toThrow(/FORBIDDEN/);
    const response = await send();
    await expect(send()).rejects.toThrow(/INTAKE_ALREADY_SENT/);
    await one(reception, "public.withdraw_intake_form($1, $2)", [clinic, response]);
    expect(await openMine(response)).toBeNull();
    await expect(submit(response)).rejects.toThrow(/INTAKE_NOT_OPEN/);
    await one(doctor, "public.set_intake_form_active($1, $2, false)", [clinic, form]);
    await expect(send()).rejects.toThrow(/INTAKE_FORM_NOT_FOUND/);
  });

  it("pauses while the clinic is read-only", async () => {
    const response = await send();
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    await expect(submit(response)).rejects.toThrow(/INTAKE_CLOSED/);
  });
});
