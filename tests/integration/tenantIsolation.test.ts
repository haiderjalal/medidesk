import { beforeAll, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

const TENANT_TABLES = [
  "clinic_locations", "clinic_members", "member_permissions", "doctor_profiles", "clinic_invitations",
  "clinic_specialties", "subscriptions", "subscription_events", "audit_logs",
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
    await t.invite(owner, clinic, `pending-${clinic}@example.test`, await t.roleId("doctor"));
  }
  const memberA = await t.addMember(ownerA, clinicA, both, "both@example.test", "receptionist");
  const memberB = await t.addMember(ownerB, clinicB, both, "both@example.test", "doctor");
  await t.as(ownerA, "select public.set_member_permission($1, $2, 'reports.read', 'grant')", [clinicA, memberA]);
  await t.as(ownerB, "select public.set_member_permission($1, $2, 'reports.read', 'grant')", [clinicB, memberB]);
});

describe("every table", () => {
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
