import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, doctor: string, reception: string, otherOwner: string;
let clinic: string, otherClinic: string, patient: string, specialty: string;

type Template = { id: string; template_key: string; version: number; name: string; specialty: string | null; questions: { id: string; label: string; type: string; required: boolean; options: string[] }[]; source: string; archived: boolean };
interface Opened { revision: number; template: { id: string; name: string; questions: Template["questions"] }; draft: Record<string, unknown>; versions: { version: number; content: Record<string, unknown> }[] }

const one = async <T>(actor: string, sql: string, params: unknown[]): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
const QUESTIONS = [{ id: "tooth", label: "Tooth", type: "short", required: true, options: [] }, { id: "pain", label: "Pain", type: "choice", required: false, options: ["None", "Severe"] }];
const EMPTY = { note: {}, vitals: {}, diagnoses: [] };
const PROCEDURE = { name: "Filling", site: "Lower left 6", performed_by: "", outcome: "Good" };

const list = (actor = doctor, clinicId = clinic) => t.as<Template>(actor, "select * from public.list_clinical_templates($1)", [clinicId]);
const saveTemplate = (name = "Dental", key: string | null = null, questions: object[] = QUESTIONS, actor = owner) => one<string>(actor, "public.save_clinical_template($1, $2, $3, $4, $5)", [clinic, key, name, specialty, JSON.stringify(questions)]);
const newest = async (key: string) => (await list()).find((row) => row.template_key === key)!;
const start = (patientId = patient) => one<string>(doctor, "public.start_consultation($1, $2, null)", [clinic, patientId]);
const open = (id: string) => one<Opened>(doctor, "public.open_consultation($1, $2)", [clinic, id]);
const choose = (id: string, revision: number, template: string, actor = doctor) => one(actor, "public.set_consultation_template($1, $2, $3, $4)", [clinic, id, revision, template]);
const save = (id: string, revision: number, content: object) => one<number>(doctor, "public.save_consultation_draft($1, $2, $3, $4)", [clinic, id, revision, JSON.stringify(content)]);
const sign = (id: string, revision: number) => one(doctor, "public.sign_clinical_note($1, $2, $3)", [clinic, id, revision]);
const amend = (id: string, version: number, content: object) => one(doctor, "public.amend_clinical_note($1, $2, $3, $4, 'Wrong tooth written')", [clinic, id, version, JSON.stringify(content)]);

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, doctor, reception, otherOwner] = await Promise.all(["owner", "d", "r", "other"].map((name) => t.createUser(`${name}@example.test`))) as [string, string, string, string];
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b", true);
  await t.addMember(owner, clinic, doctor, "d@example.test", "doctor");
  await t.addMember(owner, clinic, reception, "r@example.test", "receptionist");
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan");
  specialty = (await t.admin<{ id: string }>("select id from public.medical_specialties where code = 'dentistry'"))[0]!.id;
});

describe("the library", () => {
  it("offers a starter for every specialty, which cannot be used until a clinic saves its own", async () => {
    const starters = (await list()).filter(({ source }) => source === "starter");
    expect(starters).toHaveLength(12);
    const choice = starters.find(({ specialty: name }) => name === "Dentistry")!.questions.find(({ type }) => type === "choice")!;
    expect(choice.options).toEqual(["None", "Mild", "Moderate", "Severe"]);
    expect(starters.flatMap(({ questions }) => questions).filter(({ required }) => required)).toEqual([]);
    await expect(choose(await start(), 1, starters[0]!.id)).rejects.toThrow(/TEMPLATE_NOT_FOUND/);
  });

  it("keeps each clinic's templates to itself, and only managers change them", async () => {
    const key = await saveTemplate();
    expect((await list(otherOwner, otherClinic)).some(({ source }) => source === "clinic")).toBe(false);
    await expect(list(otherOwner)).rejects.toThrow(/FORBIDDEN/);
    await expect(list(reception)).rejects.toThrow(/FORBIDDEN/);
    await expect(saveTemplate("Mine", null, QUESTIONS, reception)).rejects.toThrow(/FORBIDDEN/);
    await expect(one(otherOwner, "public.save_clinical_template($1, $2, 'Taken', $3, $4)", [otherClinic, key, specialty, JSON.stringify(QUESTIONS)])).rejects.toThrow(/TEMPLATE_NOT_FOUND/);
    const own = await newest(key);
    const [visit] = await t.as<{ id: string }>(otherOwner, "select public.start_consultation($1, $2, null) as id", [otherClinic, await t.registerPatient(otherOwner, otherClinic, "Bilal")]);
    await expect(one(otherOwner, "public.set_consultation_template($1, $2, 1, $3)", [otherClinic, visit!.id, own.id])).rejects.toThrow(/TEMPLATE_NOT_FOUND/);
  });

  it("adds a version for each change, refuses repeated names, and never makes an answer compulsory", async () => {
    const key = await saveTemplate();
    expect((await newest(key)).questions.map(({ required }) => required)).toEqual([false, false]);
    await saveTemplate("Dental visit", key);
    expect(await newest(key)).toMatchObject({ version: 2, name: "Dental visit", archived: false });
    await expect(saveTemplate(" dental VISIT ")).rejects.toThrow(/NAME_TAKEN/);
    await expect(saveTemplate("Broken", null, [{ id: "a", label: "x", type: "image" }])).rejects.toThrow(/invalid question/);
    await expect(t.admin("update public.clinical_templates set name = 'Changed' where template_key = $1", [key])).rejects.toThrow(/cannot be changed/);
  });

  it("archives without touching notes, and frees the name", async () => {
    const key = await saveTemplate();
    const archive = (archived: boolean) => one(owner, "public.set_clinical_template_archived($1, $2, $3)", [clinic, key, archived]);
    const id = await start();
    const used = (await newest(key)).id;
    await archive(true);
    await expect(choose(id, 1, used)).rejects.toThrow(/TEMPLATE_NOT_FOUND/);
    await saveTemplate();
    await expect(archive(false)).rejects.toThrow(/NAME_TAKEN/);
  });
});

describe("a note with a template", () => {
  it("keeps the exact version, its answers and procedures through signing and correcting", async () => {
    const key = await saveTemplate();
    const id = await start();
    expect((await open(id)).template).toMatchObject({ name: "SOAP note", questions: [] });
    await choose(id, 1, (await newest(key)).id);
    const content = { ...EMPTY, answers: { tooth: " 36 ", pain: "Severe", unknown: "dropped" }, procedures: [PROCEDURE] };
    const revision = await save(id, 2, content);
    expect(await save(id, 2, content)).toBe(revision);
    await sign(id, revision);
    await saveTemplate("Dental v2", key, [QUESTIONS[1]!]);
    const signed = await open(id);
    expect(signed.template).toMatchObject({ name: "Dental", questions: [{ label: "Tooth" }, { label: "Pain" }] });
    expect(signed.versions[0]!.content).toMatchObject({ answers: { tooth: "36", pain: "Severe" }, procedures: [PROCEDURE] });
    await expect(t.admin("update public.clinical_procedures set name = 'Other'")).rejects.toThrow(/RECORD_SIGNED/);
    await expect(choose(id, revision, (await newest(key)).id)).rejects.toThrow(/RECORD_SIGNED/);
    await expect(amend(id, 1, signed.versions[0]!.content)).rejects.toThrow(/NOTHING_CHANGED/);
    await amend(id, 1, { ...signed.versions[0]!.content, answers: { tooth: "37" }, procedures: [] });
    const [corrected, original] = (await open(id)).versions;
    expect(corrected!.content.answers).toEqual({ tooth: "37" });
    expect(corrected!.content).not.toHaveProperty("procedures");
    expect(original!.content.answers).toEqual({ tooth: "36", pain: "Severe" });
  });

  it("refuses answers and procedures that do not fit", async () => {
    const id = await start();
    await choose(id, 1, (await newest(await saveTemplate())).id);
    await expect(save(id, 2, { ...EMPTY, answers: { pain: "Terrible" } })).rejects.toThrow(/INTAKE_INCOMPLETE/);
    await expect(save(id, 2, { ...EMPTY, procedures: [{ name: "x" }] })).rejects.toThrow(/invalid note/);
    await expect(save(id, 2, { ...EMPTY, procedures: Array.from({ length: 21 }, () => PROCEDURE) })).rejects.toThrow(/invalid note/);
  });

  it("clears the answers when another template is chosen, but nothing else, and only from the newest draft", async () => {
    const [first, second] = [await newest(await saveTemplate()), await newest(await saveTemplate("Dental two"))];
    const id = await start();
    await choose(id, 1, first.id);
    await save(id, 2, { ...EMPTY, note: { plan: "Rest" }, answers: { tooth: "36" }, procedures: [PROCEDURE] });
    await expect(choose(id, 2, second.id)).rejects.toThrow(/DRAFT_CHANGED/);
    await expect(choose(id, 3, second.id, owner)).rejects.toThrow(/NOT_A_DOCTOR/);
    await choose(id, 3, second.id);
    const { draft, revision } = await open(id);
    expect(revision).toBe(4);
    expect(draft).toMatchObject({ note: { plan: "Rest" }, procedures: [PROCEDURE] });
    expect(draft).not.toHaveProperty("answers");
  });

  it("starts the next visit with the newest version of what this doctor used last", async () => {
    const key = await saveTemplate();
    await choose(await start(), 1, (await newest(key)).id);
    await saveTemplate("Dental, updated", key);
    const next = await start(await t.registerPatient(reception, clinic, "Bilal Ahmed"));
    expect((await open(next)).template.name).toBe("Dental, updated");
    await one(owner, "public.set_clinical_template_archived($1, $2, true)", [clinic, key]);
    const later = await start(await t.registerPatient(reception, clinic, "Sana Malik"));
    expect((await open(later)).template.name).toBe("SOAP note");
  });
});
