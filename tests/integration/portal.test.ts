import { createHash, randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, billing: string, otherOwner: string, parent: string, stranger: string;
let clinic: string, otherClinic: string, patient: string, sibling: string, otherPatient: string;

const PHONE = "+923001234567";
const BORN = "1990-05-17";
const one = async <T>(actor: string, sql: string, params: unknown[] = []): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;

async function invite(patientId = patient, actor = reception, clinicId = clinic): Promise<string> {
  const token = randomUUID();
  await one(actor, "public.create_portal_invitation($1, $2, 'self', $3)", [clinicId, patientId, createHash("sha256").update(token).digest("hex")]);
  return token;
}
const accept = (token: string, actor = parent, born: string | null = BORN, phone: string | null = null) => one<string | null>(actor, "public.accept_portal_invitation($1, $2, $3)", [token, born, phone]);
const join = async (patientId = patient, actor = parent) => (await accept(await invite(patientId), actor))!;
const share = (kind: string, id: string, shared = true, actor = doctor, clinicId = clinic) => one(actor, "public.set_portal_share($1, $2, $3, $4)", [clinicId, kind, id, shared]);
const records = async (account: string, actor = parent) => (await t.as<{ kind: string; id: string }>(actor, "select kind, id from public.list_my_records($1)", [account])).map(({ kind, id }) => `${kind}:${id}`).sort();

async function signedVisit(patientId = patient, plan = "Rest at home"): Promise<string> {
  const id = await one<string>(doctor, "public.start_consultation($1, $2, null)", [clinic, patientId]);
  const revision = await one<number>(doctor, "public.save_consultation_draft($1, $2, 1, $3)", [clinic, id, JSON.stringify({ note: { plan }, vitals: {}, diagnoses: [] })]);
  await one(doctor, "public.sign_clinical_note($1, $2, $3)", [clinic, id, revision]);
  return id;
}
async function signedPrescription(visit: string): Promise<string> {
  await t.admin("update public.doctor_profiles set registration_number = 'PMC-1' where user_id = $1", [doctor]);
  const id = await one<string>(doctor, "public.create_prescription($1, $2)", [clinic, visit]);
  await one(doctor, "public.save_prescription_draft($1, $2, 1, 'Drink water', $3)", [clinic, id, JSON.stringify([{ medicine: "Paracetamol", dose: "1 tablet", frequency: "Twice a day" }])]);
  await one(doctor, "public.sign_prescription($1, $2, 2, null)", [clinic, id]);
  return id;
}
async function uploadedDocument(patientId = patient): Promise<{ id: string; path: string }> {
  const [row] = await t.admin<{ id: string; path: string }>("insert into public.documents (clinic_id, patient_id, title, category, file_name, mime_type, size_bytes, checksum, uploaded_by, uploaded_at) values ($1, $2, 'Blood test', 'lab_report', 'a.pdf', 'application/pdf', 10, repeat('a', 64), $3, now()) returning id, storage_path as path", [clinic, patientId, doctor]);
  await t.admin("insert into storage.objects (bucket_id, name) values ('patient-documents', $1)", [row!.path]);
  return row!;
}

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, billing, otherOwner, parent, stranger] = await Promise.all(
    ["owner", "r", "d", "b", "other", "parent", "stranger"].map((name) => t.createUser(`${name}@example.test`)),
  ) as [string, string, string, string, string, string, string];
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b", true);
  for (const [user, email, role] of [[reception, "r", "receptionist"], [doctor, "d", "doctor"], [billing, "b", "billing_staff"]] as const) await t.addMember(owner, clinic, user, `${email}@example.test`, role);
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan", PHONE);
  sibling = await t.registerPatient(reception, clinic, "Usman Khan", PHONE);
  otherPatient = await t.registerPatient(otherOwner, otherClinic, "Bilal Ahmed", PHONE);
  await t.admin("update public.patients set date_of_birth = $1", [BORN]);
});

describe("invitations", () => {
  it("open the record only to someone who knows the birth date or phone, and only once", async () => {
    const token = await invite();
    expect(await t.as(parent, "select * from public.get_portal_invitation($1)", [token])).toEqual([{ clinic_name: "Clinic clinic-a", can_use_birth_date: true, can_use_phone: true }]);
    expect(await accept(token, parent, "1990-05-18")).toBeNull();
    const account = await accept(token, parent, null, PHONE);
    expect(account).not.toBeNull();
    await expect(accept(token, stranger)).rejects.toThrow(/PORTAL_INVITATION_INVALID/);
    expect(await t.as(parent, "select account_id, patient_name from public.list_my_portals()")).toEqual([{ account_id: account, patient_name: "Ayesha Khan" }]);
  });

  it("stop working after 5 wrong answers, even for the right one", async () => {
    const token = await invite();
    for (let attempt = 0; attempt < 5; attempt += 1) expect(await accept(token, stranger, null, "+923009999999")).toBeNull();
    await expect(accept(token)).rejects.toThrow(/PORTAL_INVITATION_INVALID/);
    expect(await t.admin("select 1 from public.audit_logs where action = 'portal.invitation_locked'")).toHaveLength(1);
  });

  it("never match on missing or estimated details", async () => {
    const token = await invite();
    expect(await accept(token, parent, null, null)).toBeNull();
    await t.admin("update public.patients set dob_is_estimated = true, phone_e164 = null where id = $1", [patient]);
    expect(await accept(token)).toBeNull();
    await expect(invite()).rejects.toThrow(/PORTAL_NOTHING_TO_CHECK/);
  });

  it("end when expired, replaced or withdrawn", async () => {
    const first = await invite();
    const second = await invite();
    await expect(accept(first)).rejects.toThrow(/PORTAL_INVITATION_INVALID/);
    const [open] = await t.admin<{ id: string }>("select id from public.portal_invitations where revoked_at is null");
    await one(reception, "public.revoke_portal_invitation($1, $2)", [clinic, open!.id]);
    await expect(accept(second)).rejects.toThrow(/PORTAL_INVITATION_INVALID/);
    const third = await invite();
    await t.admin("update public.portal_invitations set expires_at = now()");
    await expect(accept(third)).rejects.toThrow(/PORTAL_INVITATION_INVALID/);
  });

  it("cannot be used by the clinic's own staff", async () => {
    await expect(accept(await invite(), reception)).rejects.toThrow(/PORTAL_STAFF_ACCOUNT/);
  });

  it("are made only by staff who may change this clinic's patients", async () => {
    for (const actor of [billing, otherOwner, parent]) await expect(invite(patient, actor)).rejects.toThrow(/FORBIDDEN/);
    await expect(invite(otherPatient)).rejects.toThrow(/PATIENT_NOT_FOUND/);
  });
});

describe("shared records", () => {
  it("stay hidden until shared, show the latest correction, and disappear again", async () => {
    const account = await join();
    const visit = await signedVisit();
    const prescription = await signedPrescription(visit);
    const file = await uploadedDocument();
    expect(await records(account)).toEqual([]);
    expect(await one(parent, "public.open_my_consultation($1, $2)", [account, visit])).toBeNull();
    expect(await one(parent, "public.open_my_prescription($1, $2)", [account, prescription])).toBeNull();
    await expect(one(parent, "public.open_my_document($1, $2)", [account, file.id])).rejects.toThrow(/DOCUMENT_NOT_FOUND/);

    await share("consultation", visit);
    await share("consultation", visit);
    await share("prescription", prescription);
    await share("document", file.id);
    expect(await records(account)).toEqual([`consultation:${visit}`, `document:${file.id}`, `prescription:${prescription}`]);
    await one(doctor, "public.amend_clinical_note($1, $2, 1, $3, 'Plan was wrong')", [clinic, visit, JSON.stringify({ note: { plan: "Come back Monday" }, vitals: {}, diagnoses: [] })]);
    expect(await one(parent, "public.open_my_consultation($1, $2)", [account, visit])).toMatchObject({ version: 2, content: { note: { plan: "Come back Monday" } } });
    const opened = await one<{ issued: object }>(parent, "public.open_my_prescription($1, $2)", [account, prescription]);
    expect(Object.keys(opened.issued).sort()).toEqual(["clinic", "doctor", "patient"]);
    expect(await one(parent, "public.open_my_document($1, $2)", [account, file.id])).toBe(file.path);

    for (const [kind, id] of [["consultation", visit], ["prescription", prescription], ["document", file.id]] as const) await share(kind, id, false);
    expect(await records(account)).toEqual([]);
    expect(await one(parent, "public.open_my_consultation($1, $2)", [account, visit])).toBeNull();
    expect(await t.admin("select count(*)::int as n from public.portal_shares where stopped_at is not null")).toEqual([{ n: 3 }]);
  });

  it("are recorded as opened by the patient", async () => {
    const account = await join();
    const visit = await signedVisit();
    await share("consultation", visit);
    await one(parent, "public.open_my_consultation($1, $2)", [account, visit]);
    await one(parent, "public.open_my_consultation($1, $2)", [account, visit]);
    expect(await t.admin("select actor_id, via_portal, resource_type from public.data_access_logs where actor_id = $1", [parent])).toEqual([{ actor_id: parent, via_portal: true, resource_type: "consultation" }]);
  });

  it("let the file itself be read only while shared and not archived", async () => {
    await join();
    const file = await uploadedDocument();
    const files = (actor: string) => t.as(actor, "select name from storage.objects");
    expect(await files(parent)).toEqual([]);
    await share("document", file.id);
    expect(await files(parent)).toEqual([{ name: file.path }]);
    expect(await files(stranger)).toEqual([]);
    await t.admin("update public.documents set archived = true where id = $1", [file.id]);
    expect(await files(parent)).toEqual([]);
  });

  it("are shared only by someone who may read them, and only when finished", async () => {
    const visit = await signedVisit();
    for (const actor of [reception, billing, otherOwner, parent]) await expect(share("consultation", visit, true, actor)).rejects.toThrow(/FORBIDDEN/);
    await expect(share("consultation", visit, true, otherOwner, otherClinic)).rejects.toThrow(/CANNOT_SHARE/);
    const open = await one<string>(doctor, "public.start_consultation($1, $2, null)", [clinic, sibling]);
    await expect(share("consultation", open)).rejects.toThrow(/CANNOT_SHARE/);
    await expect(share("prescription", visit)).rejects.toThrow(/CANNOT_SHARE/);
    await expect(share("invoice", visit)).rejects.toThrow(/invalid kind/);
  });
});

describe("a portal account", () => {
  it("reaches one patient, never a relative, a colleague's account or the clinic", async () => {
    const account = await join();
    const siblingAccount = await join(sibling, stranger);
    const visit = await signedVisit(sibling);
    await share("consultation", visit);
    expect(await records(account)).toEqual([]);
    expect(await one(parent, "public.open_my_consultation($1, $2)", [account, visit])).toBeNull();
    for (const call of ["public.get_my_portal($1)", "public.open_my_consultation($1, gen_random_uuid())", "(select count(*) from public.list_my_records($1))", "(select count(*) from public.list_my_appointments($1, true, 10, 0))"]) {
      await expect(one(parent, call, [siblingAccount]), call).rejects.toThrow(/FORBIDDEN/);
    }
    for (const table of ["patients", "appointments", "consultations", "documents", "clinics", "services", "data_access_logs"]) {
      expect(await t.as(parent, `select 1 from public.${table}`), table).toEqual([]);
    }
    expect(await t.can(parent, clinic, "patients.read")).toBe(false);
    await expect(one(parent, "public.get_portal_access($1, $2)", [clinic, patient])).rejects.toThrow(/FORBIDDEN/);
  });

  it("stops at once when staff remove it, even in a read-only clinic, and can be invited back", async () => {
    const account = await join();
    expect(await one(reception, "public.get_portal_access($1, $2)", [clinic, patient])).toMatchObject({ accounts: [{ id: account, email: "parent@example.test" }], invitation: null });
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    expect(await one(parent, "public.get_my_portal($1)", [account])).toMatchObject({ patient: { full_name: "Ayesha Khan" } });
    await expect(invite()).rejects.toThrow(/CLINIC_READ_ONLY/);
    await expect(one(otherOwner, "public.remove_portal_account($1, $2)", [clinic, account])).rejects.toThrow(/FORBIDDEN/);
    await one(reception, "public.remove_portal_account($1, $2)", [clinic, account]);
    await expect(one(parent, "public.get_my_portal($1)", [account])).rejects.toThrow(/FORBIDDEN/);
    await t.admin("update public.subscriptions set expires_at = now() + interval '9 days'");
    expect(await join()).toBe(account);
  });

  it("shows appointments without the note reception wrote", async () => {
    const account = await join();
    const service = await one<string>(owner, "public.save_service($1, null, 'Consultation', 20, 0, true, $2)", [clinic, [doctor]]);
    for (const [when, status] of [["now() + interval '1 day'", "confirmed"], ["now() - interval '1 day'", "completed"], ["now() + interval '2 days'", "cancelled"]]) {
      await t.admin(`insert into public.appointments (clinic_id, patient_id, doctor_id, service_id, starts_at, ends_at, status, note, idempotency_key, created_by) values ($1, $2, $3, $4, ${when}, ${when} + interval '20 minutes', $5, 'Difficult', gen_random_uuid(), $3)`, [clinic, patient, doctor, service, status]);
    }
    const list = (upcoming: boolean) => t.as(parent, "select * from public.list_my_appointments($1, $2, 10, 0)", [account, upcoming]);
    expect((await list(true)).map((row) => row.status)).toEqual(["confirmed"]);
    expect((await list(false)).map((row) => row.status)).toEqual(["cancelled", "completed"]);
    expect(JSON.stringify(await list(true))).not.toContain("Difficult");
  });
});
