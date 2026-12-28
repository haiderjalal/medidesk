import { createHash, randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, hiddenDoctor: string, billing: string, otherOwner: string, parent: string;
let clinic: string, otherClinic: string, patient: string, service: string, slot: string, nextSlot: string;

const PHONE = "+923001234567";
const one = async <T>(actor: string, sql: string, params: unknown[] = []): Promise<T> => (await t.as<{ v: T }>(actor, `select ${sql} as v`, params))[0]!.v;
const visit = async <T>(sql: string, params: unknown[]): Promise<T> => (await t.service(`select ${sql} as v`, params))[0]!.v as T;
const publish = (isPublic = true, booking = true, doctors = [doctor], actor = owner) => one(actor, "public.save_public_page($1, $2, $3, $4)", [clinic, isPublic, booking, doctors]);
const slots = async () => (await t.service("select v::text from public.get_public_slots('clinic-a', $1, $2, current_date + 1) as v", [doctor, service])).map((row) => row.v as string);
const ask = (startsAt = slot, phone = PHONE, key: string = randomUUID(), doctorId = doctor) => visit("public.request_booking('clinic-a', $1, $2, $3, 'Sara Ali', $4, $5)", [doctorId, service, startsAt, phone, key]);
const book = (startsAt = slot) => one<string>(reception, "public.book_appointment($1, $2, $3, $4, $5, null, gen_random_uuid())", [clinic, patient, doctor, service, startsAt]);
const firstRequest = async () => (await t.admin<{ id: string }>("select id from public.booking_requests order by created_at"))[0]!.id;
const confirm = async (actor = reception, patientId = patient, clinicId = clinic) => one<string>(actor, "public.confirm_booking_request($1, $2, $3)", [clinicId, await firstRequest(), patientId]);
const decline = async (actor = reception) => one(actor, "public.decline_booking_request($1, $2, 'Doctor away')", [clinic, await firstRequest()]);

async function joinPortal(): Promise<string> {
  const token = randomUUID();
  await one(reception, "public.create_portal_invitation($1, $2, 'self', $3)", [clinic, patient, createHash("sha256").update(token).digest("hex")]);
  return one<string>(parent, "public.accept_portal_invitation($1, null, $2)", [token, PHONE]);
}
const bookMine = (account: string, startsAt = slot, key: string = randomUUID()) => one<string>(parent, "public.book_my_appointment($1, $2, $3, $4, $5)", [account, doctor, service, startsAt, key]);

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, hiddenDoctor, billing, otherOwner, parent] = await Promise.all(
    ["owner", "r", "d", "d2", "b", "other", "parent"].map((name) => t.createUser(`${name}@example.test`)),
  ) as [string, string, string, string, string, string, string];
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b", true);
  for (const [user, email, role] of [[reception, "r", "receptionist"], [doctor, "d", "doctor"], [hiddenDoctor, "d2", "doctor"], [billing, "b", "billing_staff"]] as const) await t.addMember(owner, clinic, user, `${email}@example.test`, role);
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan", PHONE);
  service = await one<string>(owner, "public.save_service($1, null, 'Consultation', 30, 250000, true, $2)", [clinic, [doctor, hiddenDoctor]]);
  for (const id of [doctor, hiddenDoctor]) await one(owner, "public.set_doctor_hours($1, $2, $3)", [clinic, id, JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "09:00", end: "12:00" })))]);
  await publish();
  [slot, nextSlot] = await slots() as [string, string];
});

describe("the public page", () => {
  it("is off until the owner turns it on, and shows only chosen doctors, without fees", async () => {
    const page = await visit<{ name: string; accepts_booking: boolean; doctors: { id: string; services: object[] }[] }>("public.get_public_clinic('clinic-a')", []);
    expect(page).toMatchObject({ name: "Clinic clinic-a", accepts_booking: true, doctors: [{ id: doctor, services: [{ id: service, name: "Consultation", minutes: 30 }] }] });
    expect(page.doctors).toHaveLength(1);
    expect(JSON.stringify(page)).not.toMatch(/250000|example\.test/);
    expect(await visit("public.get_public_clinic('clinic-b')", [])).toBeNull();
    await publish(false);
    expect(await visit("public.get_public_clinic('clinic-a')", [])).toBeNull();
    await expect(ask()).rejects.toThrow(/ONLINE_BOOKING_CLOSED/);
  });

  it("is changed only by the clinic's own settings managers", async () => {
    for (const actor of [reception, doctor, billing, otherOwner]) await expect(publish(true, true, [doctor], actor)).rejects.toThrow(/FORBIDDEN/);
  });

  it("is reached through the server only, never with a visitor's or user's own key", async () => {
    for (const call of ["public.get_public_clinic('clinic-a')", "public.request_booking('clinic-a', gen_random_uuid(), gen_random_uuid(), now(), 'X Y', '+923001234567', gen_random_uuid())"]) {
      await expect(t.anon(`select ${call}`)).rejects.toThrow(/permission denied/);
      await expect(t.as(parent, `select ${call}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("stops taking requests when the clinic is read-only, suspended or has booking off", async () => {
    await publish(true, false);
    await expect(ask()).rejects.toThrow(/ONLINE_BOOKING_CLOSED/);
    await publish();
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    await expect(ask()).rejects.toThrow(/ONLINE_BOOKING_CLOSED/);
    expect(await visit("public.get_public_clinic('clinic-a')", [])).toMatchObject({ accepts_booking: false });
    await t.admin("update public.clinics set status = 'suspended' where id = $1", [clinic]);
    expect(await visit("public.get_public_clinic('clinic-a')", [])).toBeNull();
  });
});

describe("a request", () => {
  it("holds its time against visitors, reception and moved appointments", async () => {
    const moved = await book(nextSlot);
    await ask();
    expect(await slots()).not.toContain(slot);
    await expect(ask(slot, "+923007654321")).rejects.toThrow(/SLOT_UNAVAILABLE/);
    await expect(book()).rejects.toThrow(/SLOT_UNAVAILABLE/);
    await expect(one(reception, "public.reschedule_appointment($1, $2, $3, null)", [clinic, moved, slot])).rejects.toThrow(/SLOT_UNAVAILABLE/);
  });

  it("cannot take a booked, private, closed, distant or immediate time", async () => {
    await book();
    await expect(ask()).rejects.toThrow(/SLOT_UNAVAILABLE/);
    await expect(ask(nextSlot, PHONE, randomUUID(), hiddenDoctor)).rejects.toThrow(/DOCTOR_UNAVAILABLE/);
    const at = async (sql: string) => (await t.admin<{ v: string }>(`select (${sql})::text as v`))[0]!.v;
    await expect(ask(await at("(current_date + 2 + time '20:00') at time zone 'Asia/Karachi'"))).rejects.toThrow(/OUTSIDE_HOURS/);
    await expect(ask(await at("now() + interval '31 days'"))).rejects.toThrow(/SLOT_UNAVAILABLE/);
    await expect(ask(await at("now() + interval '1 hour'"))).rejects.toThrow(/SLOT_UNAVAILABLE/);
  });

  it("is kept once when sent twice, and one phone can hold only two", async () => {
    const key = randomUUID();
    await ask(slot, PHONE, key);
    await ask(slot, PHONE, key);
    await ask(nextSlot);
    expect(await t.admin("select count(*)::int as n from public.booking_requests")).toEqual([{ n: 2 }]);
    await expect(ask((await slots())[0])).rejects.toThrow(/TOO_MANY_REQUESTS/);
    await ask((await slots())[0], "+923007654321");
  });

  it("stops at 100 a day for one clinic", async () => {
    await t.admin("insert into public.booking_requests (clinic_id, doctor_id, service_id, starts_at, ends_at, full_name, phone_e164, status, decided_at, idempotency_key) select $1, $2, $3, now(), now() + interval '1 hour', 'Test', '+923000000000', 'declined', now(), gen_random_uuid() from generate_series(1, 100)", [clinic, doctor, service]);
    await expect(ask()).rejects.toThrow(/TOO_MANY_REQUESTS/);
  });

  it("becomes a confirmed appointment for the patient staff choose, once", async () => {
    await ask();
    const appointment = await confirm();
    expect(await t.admin("select id, patient_id, status, starts_at::text, created_by from public.appointments")).toEqual([{ id: appointment, patient_id: patient, status: "confirmed", starts_at: slot, created_by: reception }]);
    await expect(confirm()).rejects.toThrow(/BOOKING_REQUEST_DONE/);
    await expect(decline()).rejects.toThrow(/BOOKING_REQUEST_DONE/);
  });

  it("stays waiting when it could not be confirmed", async () => {
    await ask();
    await t.admin("update public.patients set status = 'archived' where id = $1", [patient]);
    await expect(confirm()).rejects.toThrow(/PATIENT_NOT_ACTIVE/);
    expect(await t.admin("select status from public.booking_requests")).toEqual([{ status: "waiting" }]);
  });

  it("frees its time when declined", async () => {
    await ask();
    await decline();
    expect(await slots()).toContain(slot);
    await book();
  });

  it("is seen and decided only by staff of that clinic who handle appointments", async () => {
    await ask();
    expect(await t.as(reception, "select full_name from public.booking_requests")).toEqual([{ full_name: "Sara Ali" }]);
    for (const actor of [otherOwner, parent]) {
      expect(await t.as(actor, "select 1 from public.booking_requests")).toEqual([]);
      await expect(confirm(actor)).rejects.toThrow(/FORBIDDEN/);
      await expect(decline(actor)).rejects.toThrow(/FORBIDDEN/);
    }
    await expect(confirm(billing)).rejects.toThrow(/FORBIDDEN/);
    await expect(confirm(otherOwner, patient, otherClinic)).rejects.toThrow(/BOOKING_REQUEST_DONE/);
    await expect(t.as(reception, "update public.booking_requests set status = 'declined'")).rejects.toThrow(/permission denied/);
  });
});

describe("booking from the portal", () => {
  it("makes a pending appointment for that patient, which the clinic confirms", async () => {
    const account = await joinPortal();
    expect(await one(parent, "public.get_my_booking_options($1)", [account])).toMatchObject([{ id: doctor }]);
    expect((await t.as(parent, "select v::text from public.get_my_open_slots($1, $2, $3, current_date + 1) as v", [account, doctor, service]))[0]).toEqual({ v: slot });
    const key = randomUUID();
    const id = await bookMine(account, slot, key);
    expect(await bookMine(account, slot, key)).toBe(id);
    expect(await t.admin("select patient_id, status from public.appointments")).toEqual([{ patient_id: patient, status: "pending" }]);
    await expect(ask()).rejects.toThrow(/SLOT_UNAVAILABLE/);
    await one(reception, "public.change_appointment_status($1, $2, 'confirmed', null)", [clinic, id]);
  });

  it("is limited to 3 waiting, and closed when online booking is off", async () => {
    const account = await joinPortal();
    const times = await slots();
    for (const time of times.slice(0, 3)) await bookMine(account, time);
    await expect(bookMine(account, times[3])).rejects.toThrow(/TOO_MANY_REQUESTS/);
    await publish(true, false);
    expect(await one(parent, "public.get_my_booking_options($1)", [account])).toEqual([]);
    await expect(bookMine(account, times[4])).rejects.toThrow(/ONLINE_BOOKING_CLOSED/);
  });

  it("works only with one's own account", async () => {
    const account = await joinPortal();
    await expect(one(otherOwner, "public.book_my_appointment($1, $2, $3, $4, gen_random_uuid())", [account, doctor, service, slot])).rejects.toThrow(/FORBIDDEN/);
  });
});
