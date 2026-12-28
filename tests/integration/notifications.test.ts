import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, otherOwner: string;
let clinic: string, patient: string, service: string;

const one = async <T>(actor: string, sql: string, params: unknown[] = []): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
/** Noon in the clinic, that many days from now. */
const day = (days: number, hour = 12) => `((now() at time zone 'Asia/Karachi')::date + ${days} + time '${hour}:00') at time zone 'Asia/Karachi'`;
const book = (when = day(5)) => one<string>(reception, `public.book_appointment($1, $2, $3, $4, ${when}, null, gen_random_uuid())`, [clinic, patient, doctor, service]);
const setStatus = (id: string, status: string) => one(reception, "public.change_appointment_status($1, $2, $3, 'Doctor is ill')", [clinic, id, status]);
const move = (id: string, when: string) => one(reception, `public.reschedule_appointment($1, $2, ${when}, null)`, [clinic, id]);
const switchClinic = (enabled: boolean, actor = owner) => one(actor, "public.set_clinic_emails($1, $2)", [clinic, enabled]);
const claim = () => t.service("select * from public.claim_notifications(50)");
const claimedKinds = async () => (await claim()).map((row) => row.kind);
const finish = (id: unknown, error: string | null, canRetry = true) => t.service("select public.finish_notification($1, $2, $3)", [id, error, canRetry]);
const queueReminders = async () => (await t.service("select public.queue_appointment_reminders() as n"))[0]!.n;
/** As if everything so far happened yesterday. */
const passADay = () => t.admin("update public.notifications set created_at = created_at - interval '1 day', next_attempt_at = next_attempt_at - interval '1 day'");

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, otherOwner] = await Promise.all(["owner", "r", "d", "other"].map((name) => t.createUser(`${name}@example.test`))) as [string, string, string, string];
  clinic = await t.createClinic(owner, "clinic-a");
  await t.createClinic(otherOwner, "clinic-b");
  for (const [user, email, role] of [[reception, "r", "receptionist"], [doctor, "d", "doctor"]] as const) await t.addMember(owner, clinic, user, `${email}@example.test`, role);
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan");
  await t.admin("update public.patients set email = 'ayesha@example.test' where id = $1", [patient]);
  service = await one<string>(owner, "public.save_service($1, null, 'Skin treatment', 30, 0, true, $2)", [clinic, [doctor]]);
  await one(owner, "public.set_doctor_hours($1, $2, $3)", [clinic, doctor, JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "00:00", end: "24:00" })))]);
  await switchClinic(true);
});

describe("which emails are written", () => {
  it("one each for confirming, moving and cancelling, without the patient, doctor or service", async () => {
    const id = await book();
    const [message] = await claim();
    expect(message).toMatchObject({ kind: "confirmed", email: "ayesha@example.test", clinic_name: "Clinic clinic-a", clinic_slug: null, has_portal: false });
    expect(JSON.stringify({ ...message, email: "" })).not.toMatch(/Ayesha|Skin/i);
    await finish(message!.id, null);
    await move(id, day(6));
    expect(await claimedKinds()).toEqual(["moved"]);
    await setStatus(id, "cancelled");
    expect(await claimedKinds()).toEqual(["cancelled"]);
  });

  it("none when the clinic, the patient or the address says no", async () => {
    await switchClinic(false);
    await book();
    await switchClinic(true);
    await one(reception, "public.set_patient_emails($1, $2, false)", [clinic, patient]);
    await book(day(6));
    await one(reception, "public.set_patient_emails($1, $2, true)", [clinic, patient]);
    await t.admin("update public.patients set email = null");
    await book(day(7));
    expect(await t.admin("select 1 from public.notifications")).toEqual([]);
  });

  it("one for a whole series", async () => {
    await t.as(reception, `select * from public.book_appointment_series($1, $2, $3, $4, ${day(5)}, null, $5, 1, 4)`, [clinic, patient, doctor, service, randomUUID()]);
    expect(await claimedKinds()).toEqual(["confirmed"]);
  });

  it("none about someone who left the waiting room, or a time that has passed", async () => {
    const id = await book();
    await t.admin("update public.appointments set starts_at = now() - interval '1 minute', ends_at = now() + interval '20 minutes' where id = $1", [id]);
    await t.admin("delete from public.notifications");
    await setStatus(id, "checked_in");
    await setStatus(id, "cancelled");
    expect(await t.admin("select 1 from public.notifications")).toEqual([]);
  });
});

describe("reminders", () => {
  it("go once, the day before, for confirmed appointments only", async () => {
    await book(day(1));
    const cancelled = await book(day(1, 14));
    await setStatus(cancelled, "cancelled");
    await book(day(2));
    await passADay();
    expect(await queueReminders()).toBe(1);
    await passADay();
    expect(await queueReminders()).toBe(0);
  });

  it("are skipped for someone written to today", async () => {
    await book(day(1));
    expect(await queueReminders()).toBe(0);
  });
});

describe("sending", () => {
  it("never announces a time or state that has changed", async () => {
    const id = await book();
    await move(id, day(6));
    await move(id, day(7));
    expect(await claimedKinds()).toEqual(["moved"]);
    expect(await t.admin("select count(*)::int as n from public.notifications where error_code = 'outdated'")).toEqual([{ n: 2 }]);
    const other = await book(day(8));
    await setStatus(other, "cancelled");
    expect(await claimedKinds()).toEqual(["cancelled"]);
  });

  it("gives each message to one server, and tries again later", async () => {
    await book();
    const [message] = await claim();
    expect(await claim()).toEqual([]);
    await finish(message!.id, "http_500");
    expect(await claim()).toEqual([]);
    await passADay();
    expect(await claim()).toHaveLength(1);
    await finish(message!.id, null);
    await passADay();
    expect(await claim()).toEqual([]);
  });

  it("gives up after 5 attempts, or at once when it cannot work", async () => {
    await book();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const [message] = await claim();
      await finish(message!.id, "http_500");
      await passADay();
    }
    expect(await claim()).toEqual([]);
    await book(day(6));
    const [message] = await claim();
    await finish(message!.id, "http_422", false);
    await passADay();
    expect(await claim()).toEqual([]);
  });
});

describe("access", () => {
  it("only the server can queue, claim or finish messages", async () => {
    for (const call of ["public.claim_notifications(1)", "public.queue_appointment_reminders()", "public.finish_notification(gen_random_uuid(), null, true)"]) {
      await expect(t.as(owner, `select ${call}`), call).rejects.toThrow(/permission denied/);
      await expect(t.anon(`select ${call}`), call).rejects.toThrow(/permission denied/);
    }
  });

  it("settings belong to the owner, and messages to the clinic", async () => {
    await book();
    for (const actor of [reception, otherOwner]) await expect(switchClinic(false, actor)).rejects.toThrow(/FORBIDDEN/);
    await expect(one(otherOwner, "public.set_patient_emails($1, $2, false)", [clinic, patient])).rejects.toThrow(/FORBIDDEN/);
    await expect(one(otherOwner, "public.set_my_emails($1, false)", [randomUUID()])).rejects.toThrow(/FORBIDDEN/);
    expect(await t.as(reception, "select kind from public.notifications")).toEqual([{ kind: "confirmed" }]);
    expect(await t.as(otherOwner, "select kind from public.notifications")).toEqual([]);
  });
});
