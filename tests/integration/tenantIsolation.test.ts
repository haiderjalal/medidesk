import { createHash, randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

const TENANT_TABLES = [
  "clinic_locations", "clinic_members", "member_permissions", "doctor_profiles", "clinic_invitations",
  "clinic_specialties", "subscriptions", "subscription_events", "audit_logs",
  "patients", "patient_contacts", "patient_identifiers", "patient_consents", "patient_medical_history",
  "allergies", "patient_medications", "documents", "data_access_logs",
  "services", "doctor_services", "doctor_availability", "availability_exceptions",
  "appointments", "appointment_status_history", "waiting_queue", "booking_requests", "notifications", "intake_forms", "intake_form_versions",
  "consultations", "medications", "prescription_templates",
];
/** Reached only through functions: medical ones record who looked, and money is never written directly. */
const SEALED_TABLES = [
  "invoices", "invoice_items", "payments", "refunds", "payment_allocations", "financial_transactions",
  "clinical_notes", "clinical_note_versions", "vitals", "diagnoses", "prescriptions", "prescription_items",
  "portal_invitations", "patient_portal_accounts", "portal_shares", "intake_responses",
  "clinical_procedures", "subscription_payments", "support_requests", "support_messages", "support_access_grants", "clinic_exports",
];

let t: TestDatabase;
let ownerA: string, ownerB: string, both: string, outsider: string, admin: string;
let clinicA: string, clinicB: string;

beforeAll(async () => {
  t = await TestDatabase.create();
  ownerA = await t.createUser("owner-a@example.test");
  ownerB = await t.createUser("owner-b@example.test");
  both = await t.createUser("both@example.test");
  outsider = await t.createUser("outsider@example.test");
  admin = await t.createUser("admin@example.test");
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
  t.secondStepDone.add(admin);
  clinicA = await t.createClinic(ownerA, "clinic-a", true);
  clinicB = await t.createClinic(ownerB, "clinic-b", true);
  for (const [owner, clinic] of [[ownerA, clinicA], [ownerB, clinicB]] as const) {
    await t.admin("insert into public.clinic_specialties (clinic_id, specialty_id) select $1, id from public.medical_specialties limit 1", [clinic]);
    await t.admin("insert into public.roles (clinic_id, key, name) values ($1, 'custom_x', 'Custom')", [clinic]);
    const patient = await t.registerPatient(owner, clinic, `Patient ${clinic}`, "+923001234567", "3520112345671");
    const add = (table: string, columns: string, values: string) =>
      t.as(owner, `insert into public.${table} (clinic_id, patient_id, ${columns}) values ($1, $2, ${values})`, [clinic, patient]);
    await add("patient_contacts", "name, relationship, phone_e164", "'Contact', 'Mother', '+923001234567'");
    await add("patient_consents", "type, version, given, method", "'treatment', '1', true, 'verbal'");
    await add("patient_medical_history", "category, description", "'condition', 'Sample'");
    await add("allergies", "substance, severity", "'Sample', 'mild'");
    await add("patient_medications", "name", "'Sample'");
    await t.admin("insert into public.documents (clinic_id, patient_id, title, category, file_name, mime_type, size_bytes, checksum, uploaded_by, uploaded_at) values ($1, $2, 'Sample', 'other', 'a.pdf', 'application/pdf', 10, repeat('a', 64), $3, now())", [clinic, patient, owner]);
    const [service] = await t.as<{ id: string }>(owner, "select public.save_service($1, null, 'Visit', 20, 100000, true, $2) as id", [clinic, [owner]]);
    await t.as(owner, "select public.set_doctor_hours($1, $2, $3)", [clinic, owner, JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "00:00", end: "24:00" })))]);
    await t.as(owner, "select public.add_availability_exception($1, $2, 'leave', '2020-01-01', '2020-01-02', null)", [clinic, owner]);
    await t.as(owner, "select public.set_clinic_emails($1, true)", [clinic]);
    await t.admin("update public.patients set email = 'sample@example.test' where id = $1", [patient]);
    await t.as(owner, "select public.book_appointment($1, $2, $3, $4, now() + interval '1 day', null, gen_random_uuid())", [clinic, patient, owner, service!.id]);
    await t.as(owner, "select public.save_public_page($1, true, true, $2)", [clinic, [owner]]);
    await t.service("select public.request_booking($1, $2, $3, now() + interval '3 days', 'Sample', '+923001234567', gen_random_uuid())", [clinic === clinicA ? "clinic-a" : "clinic-b", owner, service!.id]);
    await t.as(owner, "select public.add_walk_in($1, $2, $3, false)", [clinic, patient, owner]);
    await t.as(owner, "select public.log_medical_history_view($1, $2)", [clinic, patient]);
    const [visit] = await t.as<{ id: string }>(owner, "select public.start_consultation($1, $2, null) as id", [clinic, patient]);
    await t.as(owner, "select public.save_consultation_draft($1, $2, 1, $3)", [clinic, visit!.id, JSON.stringify({ note: { plan: "Rest" }, procedures: [{ name: "Sample" }], vitals: { pulse: 70 }, diagnoses: [{ description: "Sample", status: "confirmed" }] })]);
    await t.as(owner, "select public.sign_clinical_note($1, $2, 2)", [clinic, visit!.id]);
    await t.as(owner, "select public.set_portal_share($1, 'consultation', $2, true)", [clinic, visit!.id]);
    const portalToken = randomUUID();
    await t.as(owner, "select public.create_portal_invitation($1, $2, 'self', $3)", [clinic, patient, createHash("sha256").update(portalToken).digest("hex")]);
    const portalUser = await t.createUser(`portal-${clinic}@example.test`);
    await t.as(portalUser, "select public.accept_portal_invitation($1, null, '+923001234567')", [portalToken]);
    const [form] = await t.as<{ id: string }>(owner, "select public.save_intake_form($1, null, 'Sample', $2) as id", [clinic, JSON.stringify([{ id: "q1", label: "Sample", type: "short", required: false, options: [] }])]);
    await t.as(owner, "select public.send_intake_form($1, $2, $3)", [clinic, patient, form!.id]);
    const [drug] = await t.as<{ id: string }>(owner, "select public.create_prescription($1, $2) as id", [clinic, visit!.id]);
    await t.as(owner, "select public.save_prescription_draft($1, $2, 1, '', $3)", [clinic, drug!.id, JSON.stringify([{ medicine: "Sample" }])]);
    await t.as(owner, "insert into public.medications (clinic_id, name) values ($1, 'Sample')", [clinic]);
    await t.as(owner, "select public.save_prescription_set($1, 'Sample', $2)", [clinic, JSON.stringify([{ medicine: "Sample" }])]);
    const [bill, receipt] = [randomUUID(), randomUUID()];
    const amount = JSON.stringify([{ invoice_id: bill, amount_minor: 100 }]);
    await t.as(owner, "select public.save_invoice($1, $2, 0, $3, null, null, $4, 0, '', '', true)", [clinic, bill, patient, JSON.stringify([{ service_id: null, description: "Sample", quantity: 1, unit_price_minor: 100 }])]);
    await t.as(owner, "select public.record_payment($1, $2, $3, 'cash', '', $4)", [clinic, receipt, patient, amount]);
    await t.as(owner, "select public.record_refund($1, gen_random_uuid(), $2, 'cash', '', 'Sample', $3)", [clinic, receipt, amount]);
    await t.as(owner, "select public.save_clinical_template($1, null, 'Sample', id, $2) from public.medical_specialties limit 1", [clinic, JSON.stringify([{ id: "q1", label: "Sample", type: "short", required: false, options: [] }])]);
    await t.as(owner, "select public.create_support_request($1, gen_random_uuid(), 'question', 'Sample', 'Sample')", [clinic]);
    await t.as(admin, "select public.platform_request_access($1, 'Sample', 1)", [clinic]);
    await t.service("select public.start_clinic_export($1, $2)", [clinic, owner]);
    const [plan] = await t.as<{ id: string }>(admin, "select public.platform_save_plan(null, $1, 100, 'month', null, null, null, true) as id", [`Plan ${clinic}`]);
    await t.as(admin, "select public.platform_set_plan($1, $2, now() + interval '1 month', gen_random_uuid(), 100, 'cash', '', 'Sample')", [clinic, plan!.id]);
    await t.invite(owner, clinic, `pending-${clinic}@example.test`, await t.roleId("doctor"));
  }
  const memberA = await t.addMember(ownerA, clinicA, both, "both@example.test", "receptionist");
  const memberB = await t.addMember(ownerB, clinicB, both, "both@example.test", "doctor");
  await t.as(ownerA, "select public.set_member_permission($1, $2, 'reports.read', 'grant')", [clinicA, memberA]);
  await t.as(ownerB, "select public.set_member_permission($1, $2, 'reports.read', 'grant')", [clinicB, memberB]);
});

describe("every table", () => {
  it("asks for access once per query, never once per row", async () => {
    const rules = await t.admin<{ rule: string }>(
      "select tablename || '.' || policyname as rule from pg_policies where schemaname = 'public' and cmd in ('SELECT', 'ALL') and qual ~ '(is_active_member|has_permission|manages_user|can_read_role)\\('");
    expect(rules).toEqual([]);
  });

  it("has row level security enabled", async () => {
    const rows = await t.admin("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity");
    expect(rows).toEqual([]);
  });

  it("gives anonymous visitors no table or function access", async () => {
    const tables = await t.admin("select relname from pg_class c where relnamespace = 'public'::regnamespace and relkind in ('r','p','v') and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate') or has_any_column_privilege('anon', c.oid, 'select,insert,update'))");
    const functions = await t.admin("select proname from pg_proc p where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')");
    expect({ tables, functions }).toEqual({ tables: [], functions: [] });
    await expect(t.anon("select * from public.clinics")).rejects.toThrow(/permission denied/);
  });

  it("never lets signed-in users delete or truncate", async () => {
    const rows = await t.admin("select relname from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('authenticated', c.oid, 'delete,truncate')");
    expect(rows).toEqual([]);
  });

  it("pins the search path of every security definer function", async () => {
    const rows = await t.admin("select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosecdef and not coalesce(proconfig::text like '%search_path=%', false)");
    expect(rows).toEqual([]);
  });

  it("indexes every foreign key", async () => {
    const rows = await t.admin(`
      select c.conrelid::regclass::text as tbl, c.conname from pg_constraint c
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
        and not exists (select 1 from pg_index i where i.indrelid = c.conrelid
          and (i.indkey::int2[])[0:cardinality(c.conkey)-1] @> c.conkey)`);
    expect(rows).toEqual([]);
  });
});

describe("clinic isolation", () => {
  it.each(TENANT_TABLES)("%s: an owner sees their own rows and none of another clinic's", async (table) => {
    const total = await t.admin(`select 1 from public.${table} where clinic_id = $1`, [clinicB]);
    expect(total.length, "fixture must contain clinic B rows").toBeGreaterThan(0);
    const rows = await t.as<{ clinic_id: string }>(ownerA, `select clinic_id from public.${table}`);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => row.clinic_id !== clinicA)).toEqual([]);
  });

  it("hides clinics, custom roles and profiles of other clinics", async () => {
    expect(await t.as(ownerA, "select id from public.clinics")).toEqual([{ id: clinicA }]);
    expect(await t.as(ownerA, "select id from public.roles where clinic_id = $1", [clinicB])).toEqual([]);
    expect(await t.as(ownerA, "select id from public.profiles where id = $1", [ownerB])).toEqual([]);
  });

  it.each(SEALED_TABLES)("%s: nobody can read or write it directly", async (table) => {
    expect((await t.admin(`select 1 from public.${table}`)).length).toBeGreaterThan(0);
    for (const user of [ownerA, both, outsider, admin]) {
      await expect(t.as(user, `select 1 from public.${table}`)).rejects.toThrow(/permission denied/);
      await expect(t.as(user, `update public.${table} set clinic_id = clinic_id`)).rejects.toThrow(/permission denied/);
    }
  });

  it("shows a clinic's note templates to that clinic only, and MediDesk's to everyone", async () => {
    const owners = async (user: string) => (await t.as<{ clinic_id: string | null }>(user, "select distinct clinic_id from public.clinical_templates order by 1")).map((row) => row.clinic_id);
    expect(await owners(ownerA)).toEqual([clinicA, null]);
    expect(await owners(outsider)).toEqual([null]);
  });

  describe("every function that takes a clinic", () => {
    interface ClinicFunction { name: string; args: string[]; types: string[]; volatile: boolean }
    /** Which record of clinic A to aim at, by argument name. Anything else gets a value of the right type. */
    const TARGETS: Record<string, string> = {
      p_patient_id: "patients", p_consultation_id: "consultations", p_prescription_id: "prescriptions", p_invoice_id: "invoices", p_payment_id: "payments",
      p_document_id: "documents", p_appointment_id: "appointments", p_service_id: "services", p_response_id: "intake_responses", p_form_id: "intake_forms",
      p_entry_id: "waiting_queue", p_identifier_id: "patient_identifiers", p_exception_id: "availability_exceptions", p_invitation_id: "clinic_invitations",
      p_member_id: "clinic_members", p_account_id: "patient_portal_accounts", p_grant_id: "support_access_grants", p_template_id: "clinical_templates", p_id: "support_requests", p_export_id: "clinic_exports",
    };
    const VALUES: Record<string, unknown> = {
      text: "active", uuid: randomUUID(), date: "2026-01-01", integer: 1, bigint: 1, boolean: true, jsonb: "[]", "timestamp with time zone": "2030-01-01", "timestamp without time zone": "2030-01-01", "uuid[]": [], "text[]": [],
    };
    let functions: ClinicFunction[];
    const ids = new Map<string, string>();

    beforeAll(async () => {
      functions = await t.admin<ClinicFunction & Record<string, unknown>>(`select proname as name, proargnames[1:pronargs] as args, proargtypes::regtype[]::text[] as types, provolatile = 'v' as volatile
        from pg_proc p where pronamespace = 'public'::regnamespace and 'p_clinic_id' = any (proargnames[1:pronargs]) and has_function_privilege('authenticated', oid, 'execute') order by 1`);
      for (const table of Object.values(TARGETS)) ids.set(table, (await t.admin<{ id: string }>(`select id from public.${table} where clinic_id = $1 limit 1`, [clinicA]))[0]!.id);
    });

    const call = async (user: string, clinic: string, { name, args, types }: ClinicFunction): Promise<{ error?: string; rows: Record<string, unknown>[] }> => {
      const values = args.map((arg, index) => {
        if (arg === "p_clinic_id") return clinic;
        if (arg === "p_doctor_id") return ownerA;
        if (arg === "p_kind") return "consultation";
        return TARGETS[arg] ? ids.get(TARGETS[arg]) : VALUES[types[index]!];
      });
      try {
        return { rows: await t.as(user, `select * from public.${name}(${types.map((type, index) => `$${index + 1}::${type}`).join(", ")})`, values) };
      } catch (error) {
        return { error: (error as Error).message, rows: [] };
      }
    };
    const fingerprint = async (): Promise<string> => {
      const parts: string[] = [];
      for (const table of [...TENANT_TABLES, ...SEALED_TABLES]) parts.push(`${table}:${(await t.admin<{ h: string }>(`select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as h from public.${table} x where clinic_id = $1`, [clinicA]))[0]!.h}`);
      return parts.join("\n");
    };

    it("refuses strangers and other clinics' owners by permission, before looking at anything else", async () => {
      expect(functions.length).toBeGreaterThan(80);
      const before = await fingerprint();
      const answered: string[] = [];
      for (const user of [outsider, ownerB]) {
        for (const target of functions) {
          const { error, rows } = await call(user, clinicA, target);
          const isEmpty = rows.every((row) => Object.values(row).every((value) => value === null));
          if (error ? !/FORBIDDEN|permission denied/.test(error) : !isEmpty) answered.push(`${target.name}: ${error ?? JSON.stringify(rows).slice(0, 120)}`);
        }
      }
      expect(answered).toEqual([]);
      expect(await fingerprint()).toBe(before);
    });

    it("never reaches another clinic's records through one's own clinic", async () => {
      const before = await fingerprint();
      const leaked: string[] = [];
      const secrets = [...ids.values(), `Patient ${clinicA}`];
      for (const target of functions) {
        const { rows } = await call(ownerB, clinicB, target);
        const text = JSON.stringify(rows);
        if (secrets.some((secret) => text.includes(secret))) leaked.push(target.name);
      }
      expect(leaked).toEqual([]);
      expect(await fingerprint()).toBe(before);
    });
  });

  it("shows an outsider nothing", async () => {
    for (const table of ["clinics", ...TENANT_TABLES]) {
      expect(await t.as(outsider, `select 1 from public.${table}`), table).toEqual([]);
    }
  });

  it("blocks updates and inserts into another clinic", async () => {
    expect(await t.as(ownerA, "update public.clinics set name = 'Hacked' where id = $1 returning id", [clinicB])).toEqual([]);
    expect(await t.as(ownerA, "update public.clinic_locations set name = 'Hacked' where clinic_id = $1 returning id", [clinicB])).toEqual([]);
    await expect(t.as(ownerA, "insert into public.clinic_locations (clinic_id, name) values ($1, 'X')", [clinicB])).rejects.toThrow(/row-level security/);
  });

  it("does not let a row move to another clinic", async () => {
    await expect(t.as(ownerA, "update public.clinic_locations set clinic_id = $1", [clinicB])).rejects.toThrow(/permission denied/);
    await expect(t.admin("update public.clinic_locations set clinic_id = $1 where clinic_id = $2", [clinicB, clinicA])).rejects.toThrow(/cannot be changed/);
  });

  it("rejects references across clinics even for the database owner", async () => {
    const [roleB] = await t.admin("select id from public.roles where clinic_id = $1", [clinicB]);
    await expect(t.admin("update public.clinic_members set role_id = $1 where clinic_id = $2 and user_id = $3", [roleB!.id, clinicA, both])).rejects.toThrow(/another clinic/);
    await expect(t.admin("insert into public.doctor_profiles (clinic_id, user_id) values ($1, $2)", [clinicA, ownerB])).rejects.toThrow(/foreign key/);
    const memberB = await t.memberId(clinicB, both);
    await expect(t.admin("insert into public.member_permissions (clinic_id, member_id, permission_id, effect) select $1, $2, id, 'grant' from public.permissions where key = 'audit.read'", [clinicA, memberB])).rejects.toThrow(/foreign key/);
  });

  it("blocks workflow functions aimed at another clinic", async () => {
    const memberB = await t.memberId(clinicB, both);
    const doctor = await t.roleId("doctor");
    await expect(t.as(ownerA, "select public.update_member($1, $2, $3, 'removed')", [clinicB, memberB, doctor])).rejects.toThrow(/FORBIDDEN/);
    await expect(t.as(ownerA, "select public.update_member($1, $2, $3, 'removed')", [clinicA, memberB, doctor])).rejects.toThrow(/MEMBER_NOT_FOUND/);
    await expect(t.invite(ownerA, clinicB, "x@example.test", doctor)).rejects.toThrow(/FORBIDDEN/);
    await expect(t.as(ownerA, "select public.save_clinic_role($1, null, 'Spy', '{}')", [clinicB])).rejects.toThrow(/FORBIDDEN/);
  });

  it("keeps one user's permissions separate in each clinic", async () => {
    expect(await t.can(both, clinicA, "consultations.read")).toBe(false);
    expect(await t.can(both, clinicB, "consultations.read")).toBe(true);
    expect(await t.can(both, clinicA, "payments.record")).toBe(true);
    expect(await t.can(both, clinicB, "payments.record")).toBe(false);
  });
});

describe("platform administrators", () => {
  it("see clinics and subscriptions but hold no clinic permission", async () => {
    expect(await t.as(admin, "select id from public.clinics")).toHaveLength(2);
    expect(await t.as(admin, "select id from public.subscriptions")).toHaveLength(2);
    expect(await t.can(admin, clinicA, "patients.read")).toBe(false);
    expect(await t.as(admin, "select id from public.clinic_members")).toEqual([]);
    expect(await t.as(admin, "select id from public.audit_logs where action not like 'platform.%'")).toEqual([]);
  });

  it("cannot be created or impersonated through the API", async () => {
    await expect(t.as(ownerA, "insert into public.platform_admins (user_id) values ($1)", [ownerA])).rejects.toThrow(/permission denied/);
    await expect(t.as(ownerA, "select public.platform_set_clinic_status($1, 'suspended', 'because')", [clinicB])).rejects.toThrow(/FORBIDDEN/);
  });
});
