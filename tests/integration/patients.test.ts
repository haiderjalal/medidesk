import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, billing: string, admin: string, otherOwner: string;
let clinic: string, otherClinic: string, patient: string, otherPatient: string;

const CNIC = "3520112345671";
const CLINICAL = ["patient_medical_history", "allergies", "patient_medications"] as const;
const INSERTS = {
  patient_contacts: ["name, relationship, phone_e164", "'Sana', 'Mother', '+923001234567'"],
  patient_identifiers: ["type, value", "'passport', upper(left(md5(random()::text), 10))"],
  patient_consents: ["type, version, given, method", "'treatment', '1', true, 'written'"],
  patient_medical_history: ["category, description", "'condition', 'Asthma'"],
  allergies: ["substance, severity", "'Penicillin', 'severe'"],
  patient_medications: ["name", "'Salbutamol'"],
} as const;
type ChildTable = keyof typeof INSERTS;
const TABLES = Object.keys(INSERTS) as ChildTable[];

const add = (actor: string, table: ChildTable, clinicId = clinic, patientId = patient) =>
  t.as(actor, `insert into public.${table} (clinic_id, patient_id, ${INSERTS[table][0]}) values ($1, $2, ${INSERTS[table][1]})`, [clinicId, patientId]);
const search = async (actor: string, query: string, status = "active", clinicId = clinic) =>
  (await t.as<{ full_name: string }>(actor, "select full_name from public.search_patients($1, $2, $3, 20, 0)", [clinicId, query, status])).map((row) => row.full_name);
const lapse = () => t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, billing, admin, otherOwner] = await Promise.all(
    ["owner", "r", "d", "b", "admin", "other"].map((name) => t.createUser(`${name}@example.test`)),
  ) as [string, string, string, string, string, string];
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
  t.secondStepDone.add(admin);
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b");
  await t.addMember(owner, clinic, reception, "r@example.test", "receptionist");
  await t.addMember(owner, clinic, doctor, "d@example.test", "doctor");
  await t.addMember(owner, clinic, billing, "b@example.test", "billing_staff");
  patient = await t.registerPatient(reception, clinic, "Ayesha Raza Khan", "+923001234567", CNIC);
  otherPatient = await t.registerPatient(otherOwner, otherClinic, "Ayesha Raza Khan", "+923001234567", CNIC);
});

describe("registration", () => {
  it("numbers patients per clinic without gaps, even after a failure", async () => {
    await expect(t.registerPatient(reception, clinic, "Bilal Ahmed", null, CNIC)).rejects.toThrow(/IDENTIFIER_TAKEN/);
    await t.registerPatient(reception, clinic, "Bilal Ahmed");
    const rows = await t.admin("select clinic_id, patient_number from public.patients order by clinic_id = $1 desc, patient_number", [clinic]);
    expect(rows).toEqual([
      { clinic_id: clinic, patient_number: "P-000001" },
      { clinic_id: clinic, patient_number: "P-000002" },
      { clinic_id: otherClinic, patient_number: "P-000001" },
    ]);
  });

  it("needs permission, and is closed to other clinics and lapsed ones", async () => {
    await expect(t.registerPatient(billing, clinic, "Someone")).rejects.toThrow(/FORBIDDEN/);
    await expect(t.registerPatient(otherOwner, clinic, "Someone")).rejects.toThrow(/FORBIDDEN/);
    await expect(t.registerPatient(admin, clinic, "Someone")).rejects.toThrow(/FORBIDDEN/);
    await lapse();
    await expect(t.registerPatient(reception, clinic, "Someone")).rejects.toThrow(/CLINIC_READ_ONLY/);
    expect(await search(reception, "ayesha")).toEqual(["Ayesha Raza Khan"]);
  });

  it("suggests possible duplicates by CNIC, phone and similar name, within the clinic only", async () => {
    await t.registerPatient(reception, clinic, "Ayesha Raza Kahn", "+923009999999");
    await t.registerPatient(reception, clinic, "Zubair Malik", "+923001234567");
    await t.registerPatient(reception, clinic, "Ayesha Tariq");
    const find = (actor: string, name: string, phone: string | null, cnic: string | null) =>
      t.as(actor, "select full_name, matched_on from public.find_duplicate_patients($1, $2, $3, $4)", [clinic, name, phone, cnic]);
    expect(await find(reception, "Ayesha Raza Khan", "+923001234567", CNIC)).toEqual([
      { full_name: "Ayesha Raza Khan", matched_on: "cnic" },
      { full_name: "Zubair Malik", matched_on: "phone" },
      { full_name: "Ayesha Raza Kahn", matched_on: "name" },
    ]);
    expect(await find(reception, "Nobody Similar", null, null)).toEqual([]);
    await expect(find(otherOwner, "Ayesha Raza Khan", null, null)).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("search", () => {
  it("finds by part of a name, number, phone and CNIC", async () => {
    for (const query of ["ayesha khan", "P-000001", "p-000001", "1", "0300 1234567", "+92 300 1234567", "1234567", "35201-1234567-1", ""]) {
      expect(await search(reception, query), query).toEqual(["Ayesha Raza Khan"]);
    }
    for (const query of ["bilal", "2", "0301 1234567", "%", "_", "35201-1234567-2"]) expect(await search(reception, query), query).toEqual([]);
  });

  it("hides archived patients unless asked, and pages with a total", async () => {
    for (const name of ["Bilal", "Danish", "Hina"]) await t.registerPatient(reception, clinic, name);
    expect(await t.as(reception, "select full_name, total from public.search_patients($1, 'i', 'active', 2, 0)", [clinic])).toEqual([
      { full_name: "Bilal", total: 3 }, { full_name: "Danish", total: 3 },
    ]);
    await t.as(reception, "update public.patients set status = 'archived' where id = $1", [patient]);
    expect(await search(reception, "ayesha")).toEqual([]);
    expect(await search(reception, "ayesha", "archived")).toEqual(["Ayesha Raza Khan"]);
    await t.as(reception, "update public.patients set status = 'active' where id = $1", [patient]);
    expect(await search(reception, "ayesha")).toEqual(["Ayesha Raza Khan"]);
  });

  it("returns nothing for another clinic", async () => {
    expect(await search(otherOwner, "")).toEqual([]);
    expect(await search(admin, "")).toEqual([]);
  });
});

describe("patient records", () => {
  it.each(TABLES)("%s: another clinic can neither write nor reference it", async (table) => {
    await add(owner, table);
    await expect(add(otherOwner, table)).rejects.toThrow(/row-level security/);
    await expect(add(owner, table, clinic, otherPatient)).rejects.toThrow(/foreign key/);
    if (table === "patient_consents") return;
    const column = table === "patient_contacts" || table === "patient_identifiers" ? "active = false" : "status = 'entered_in_error'";
    expect(await t.as(otherOwner, `update public.${table} set ${column} where clinic_id = $1 returning id`, [clinic])).toEqual([]);
  });

  it.each(CLINICAL)("%s: closed to reception, billing and platform admins", async (table) => {
    await add(doctor, table);
    expect(await t.as(doctor, `select id from public.${table}`)).toHaveLength(1);
    for (const user of [reception, billing, admin]) {
      expect(await t.as(user, `select id from public.${table}`)).toEqual([]);
      await expect(add(user, table)).rejects.toThrow(/row-level security/);
    }
    await expect(t.as(reception, "select public.log_medical_history_view($1, $2)", [clinic, patient])).rejects.toThrow(/FORBIDDEN/);
  });

  it("clinical entries can be marked as mistakes but not rewritten", async () => {
    await add(doctor, "allergies");
    await expect(t.as(doctor, "update public.allergies set substance = 'Aspirin'")).rejects.toThrow(/permission denied/);
    expect(await t.as(doctor, "update public.allergies set status = 'entered_in_error' returning recorded_by")).toEqual([{ recorded_by: doctor }]);
  });

  it("consents and access logs cannot be changed, even by the database owner", async () => {
    await add(reception, "patient_consents");
    await t.as(doctor, "select public.log_medical_history_view($1, $2)", [clinic, patient]);
    for (const table of ["patient_consents", "data_access_logs"]) {
      await expect(t.admin(`update public.${table} set created_at = now()`)).rejects.toThrow(/append-only/);
      await expect(t.admin(`delete from public.${table}`)).rejects.toThrow(/append-only/);
    }
  });

  it("a suspended member loses access at once", async () => {
    await t.as(owner, "select public.update_member($1, $2, $3, 'suspended')", [clinic, await t.memberId(clinic, reception), await t.roleId("receptionist")]);
    expect(await search(reception, "")).toEqual([]);
    await expect(t.as(reception, "select public.find_duplicate_patients($1, 'x', null, null)", [clinic])).rejects.toThrow(/FORBIDDEN/);
  });

  it("audits changes by field name, without values", async () => {
    await t.as(reception, "update public.patients set city = 'Lahore' where id = $1", [patient]);
    expect(await t.as(owner, "select action, metadata from public.audit_logs where resource_id = $1 order by action", [patient])).toEqual([
      { action: "patients.created", metadata: {} }, { action: "patients.updated", metadata: { fields: ["city"] } },
    ]);
  });
});

describe("identifiers", () => {
  it("show only the last digits; revealing one is logged", async () => {
    await expect(t.as(reception, "select value from public.patient_identifiers")).rejects.toThrow(/permission denied/);
    const [row] = await t.as<{ id: string; last_four: string }>(reception, "select id, last_four from public.patient_identifiers");
    expect(row!.last_four).toBe("5671");
    expect(await t.as(reception, "select public.reveal_patient_identifier($1, $2) as value", [clinic, row!.id])).toEqual([{ value: CNIC }]);
    expect(await t.as(owner, "select actor_id, patient_id, resource_type, resource_id from public.data_access_logs")).toEqual([
      { actor_id: reception, patient_id: patient, resource_type: "identifier", resource_id: row!.id },
    ]);
    expect(await t.as(reception, "select id from public.data_access_logs")).toEqual([]);
    await expect(t.as(otherOwner, "select public.reveal_patient_identifier($1, $2)", [clinic, row!.id])).rejects.toThrow(/FORBIDDEN/);
    await expect(t.as(otherOwner, "select public.reveal_patient_identifier($1, $2)", [otherClinic, row!.id])).rejects.toThrow(/PATIENT_NOT_FOUND/);
  });
});

describe("documents", () => {
  const draft = async (actor: string, clinicId = clinic, patientId = patient): Promise<string> => {
    const id = randomUUID();
    await t.as(actor, "insert into public.documents (id, clinic_id, patient_id, title, category, file_name, mime_type, size_bytes, checksum) values ($1, $2, $3, 'Report', 'lab_report', 'r.pdf', 'application/pdf', 10, repeat('a', 64))", [id, clinicId, patientId]);
    return id;
  };
  const upload = (actor: string, path: string) => t.as(actor, "insert into storage.objects (bucket_id, name) values ('patient-documents', $1)", [path]);
  const finish = (actor: string, id: string) => t.as(actor, "select public.finish_document_upload($1, $2)", [clinic, id]);
  const files = (actor: string) => t.as(actor, "select name from storage.objects");

  it("appear only once the file is stored, and opening one is logged", async () => {
    const id = await draft(doctor);
    const path = `${clinic}/${patient}/${id}`;
    await expect(finish(doctor, id)).rejects.toThrow(/DOCUMENT_NOT_FOUND/);
    await upload(doctor, path);
    expect(await files(doctor)).toEqual([]);
    await finish(doctor, id);
    expect(await files(doctor)).toEqual([{ name: path }]);
    expect(await t.as(doctor, "select id from public.documents")).toEqual([{ id }]);
    expect(await t.as(doctor, "select public.open_document($1, $2) as path", [clinic, id])).toEqual([{ path }]);
    expect(await t.as(owner, "select actor_id, resource_type from public.data_access_logs")).toEqual([{ actor_id: doctor, resource_type: "document" }]);
    await expect(upload(doctor, path)).rejects.toThrow(/row-level security/);
    expect(await t.as(doctor, "update storage.objects set name = 'x' returning name")).toEqual([]);
    expect(await t.as(doctor, "delete from storage.objects returning name")).toEqual([]);
    for (const user of [reception, billing, admin, otherOwner]) {
      expect(await files(user)).toEqual([]);
      expect(await t.as(user, "select id from public.documents")).toEqual([]);
      await expect(t.as(user, "select public.open_document($1, $2)", [clinic, id])).rejects.toThrow(/FORBIDDEN/);
    }
  });

  it("reject files with no matching upload, other people's uploads and other clinics", async () => {
    const id = await draft(doctor);
    await expect(upload(doctor, `${clinic}/${patient}/${randomUUID()}`)).rejects.toThrow(/row-level security/);
    await expect(upload(owner, `${clinic}/${patient}/${id}`)).rejects.toThrow(/row-level security/);
    await expect(upload(otherOwner, `${clinic}/${patient}/${id}`)).rejects.toThrow(/row-level security/);
    await expect(draft(reception)).rejects.toThrow(/row-level security/);
    await expect(draft(otherOwner)).rejects.toThrow(/row-level security/);
    await expect(draft(doctor, clinic, otherPatient)).rejects.toThrow(/foreign key/);
  });
});
