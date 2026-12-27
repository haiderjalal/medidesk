import { beforeEach, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, clinic: string;

beforeEach(async () => {
  t = await TestDatabase.create();
  owner = await t.createUser("owner@example.test");
  clinic = await t.createClinic(owner, "my-clinic");
});

it("a token stops working in the database as soon as its session ends", async () => {
  expect(await t.can(owner, clinic, "patients.read")).toBe(true);
  await t.admin("delete from auth.sessions where user_id = $1", [owner]);
  expect(await t.can(owner, clinic, "patients.read")).toBe(false);
  expect(await t.as(owner, "select 1 from public.clinics")).toEqual([]);
  expect(await t.as(owner, "select * from public.list_my_sessions()")).toEqual([]);
});

it("a token cannot borrow another user's session, and admins need a live one too", async () => {
  const other = await t.createUser("other@example.test");
  t.sessionIds.set(owner, t.sessionIds.get(other)!);
  expect(await t.can(owner, clinic, "patients.read")).toBe(false);
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [other]);
  t.secondStepDone.add(other);
  expect(await t.as(other, "select 1 from public.clinics")).toHaveLength(1);
  await t.admin("delete from auth.sessions where user_id = $1", [other]);
  expect(await t.as(other, "select 1 from public.clinics")).toEqual([]);
});

it("lists only the caller's live sessions, current first", async () => {
  await t.createUser("other@example.test");
  await t.admin("insert into auth.sessions (user_id, not_after) values ($1, now() - interval '1 hour')", [owner]);
  const current = await t.startSession(owner, "Phone");
  const rows = await t.as(owner, "select id, user_agent, is_current from public.list_my_sessions()");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toEqual({ id: current, user_agent: "Phone", is_current: true });
  expect(rows[1]).toMatchObject({ is_current: false });
});
