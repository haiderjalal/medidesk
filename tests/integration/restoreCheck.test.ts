import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { beforeAll, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let clinic: string, patient: string, owner: string;
const check = async (): Promise<Map<string, string>> => {
  const rows = await t.admin<{ item: string; result: string }>(await readFile("supabase/checks/restore_check.sql", "utf8"));
  return new Map(rows.map(({ item, result }) => [item, result]));
};
const PROBLEMS = ["tables without row level security", "tables or functions open to visitors", "patients whose balance does not add up", "signed notes without a signed version", "clinics without an owner", "staff without an account"];

beforeAll(async () => {
  t = await TestDatabase.create();
  owner = await t.createUser("owner@example.test");
  clinic = await t.createClinic(owner, "restore", true);
  patient = await t.registerPatient(owner, clinic, "Sample");
  const [paid, voided, receipt] = [randomUUID(), randomUUID(), randomUUID()];
  const items = JSON.stringify([{ service_id: null, description: "Visit", quantity: 1, unit_price_minor: 5000 }]);
  for (const id of [paid, voided]) await t.as(owner, "select public.save_invoice($1, $2, 0, $3, null, null, $4, 0, '', '', true)", [clinic, id, patient, items]);
  await t.as(owner, "select public.void_invoice($1, $2, 'Made by mistake')", [clinic, voided]);
  await t.as(owner, "select public.record_payment($1, $2, $3, 'cash', '', $4)", [clinic, receipt, patient, JSON.stringify([{ invoice_id: paid, amount_minor: 4000 }])]);
  await t.as(owner, "select public.record_refund($1, gen_random_uuid(), $2, 'cash', '', 'Sample', $3)", [clinic, receipt, JSON.stringify([{ invoice_id: paid, amount_minor: 1000 }])]);
});

it("counts every table and finds nothing wrong in a healthy database", async () => {
  const result = await check();
  expect(result.get("public.patients")).toBe("1");
  expect(result.get("payments, in paisa")).toBe("4000");
  expect(PROBLEMS.map((name) => result.get(name))).toEqual(PROBLEMS.map(() => "0"));
});

it("notices missing money and missing protection", async () => {
  await t.admin("set session_replication_role = replica");
  await t.admin("delete from public.refunds");
  await t.admin("alter table public.patients disable row level security");
  const result = await check();
  expect(result.get("patients whose balance does not add up")).toBe("1");
  expect(result.get("tables without row level security")).toBe("1");
});
