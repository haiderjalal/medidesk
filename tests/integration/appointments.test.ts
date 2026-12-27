import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { TestDatabase } from "../support/database";

let t: TestDatabase;
let owner: string, reception: string, doctor: string, secondDoctor: string, billing: string, otherOwner: string, admin: string;
let clinic: string, otherClinic: string, patient: string, secondPatient: string, service: string, monday: string;

const HOURS = [{ weekday: 1, start: "09:00", end: "10:00" }, { weekday: 1, start: "11:00", end: "12:00" }];
const setHours = (actor: string, hours: object[], doctorId = doctor, clinicId = clinic) =>
  t.as(actor, "select public.set_doctor_hours($1, $2, $3)", [clinicId, doctorId, JSON.stringify(hours)]);
/** A clinic-local moment, `days` after the coming Monday, as an instant. */
const at = async (time: string, days = 0, zone = "Asia/Karachi"): Promise<string> => {
  const [row] = await t.admin<{ moment: Date }>("select (($1::date + $2::int) + $3::time) at time zone $4 as moment", [monday, days, time, zone]);
  return row!.moment.toISOString();
};
const book = async (actor: string, startsAt: string, options: { patientId?: string; doctorId?: string; key?: string; clinicId?: string; serviceId?: string } = {}): Promise<string> => {
  const [row] = await t.as<{ id: string }>(actor, "select public.book_appointment($1, $2, $3, $4, $5, null, $6) as id", [
    options.clinicId ?? clinic, options.patientId ?? patient, options.doctorId ?? doctor, options.serviceId ?? service, startsAt, options.key ?? randomUUID(),
  ]);
  return row!.id;
};
const slots = async (days = 1, from = monday, ignore: string | null = null, actor = reception, zone = "Asia/Karachi"): Promise<string[]> =>
  (await t.as<{ time: string }>(actor, "select to_char(slot_start at time zone $6, 'Dy HH24:MI') as time from public.get_open_slots($1, $2, $3, $4::date, $5, $7)", [clinic, doctor, service, from, days, zone, ignore])).map((row) => row.time);
const saveService = async (actor: string, name: string, minutes: number, doctors: string[], id: string | null = null): Promise<string> => {
  const [row] = await t.as<{ id: string }>(actor, "select public.save_service($1, $2, $3, $4, 150000, true, $5) as id", [clinic, id, name, minutes, doctors]);
  return row!.id;
};
const setStatus = (actor: string, id: string, status: string, reason: string | null = null) =>
  t.as(actor, "select public.change_appointment_status($1, $2, $3, $4)", [clinic, id, status, reason]);
const statusOf = async (id: string) => (await t.admin<{ status: string }>("select status from public.appointments where id = $1", [id]))[0]!.status;
const except = async (actor: string, kind: string, starts: string, ends: string, doctorId: string | null = doctor): Promise<number> =>
  (await t.as<{ n: number }>(actor, "select public.add_availability_exception($1, $2, $3, $4::timestamp, $5::timestamp, null) as n", [clinic, doctorId, kind, starts, ends]))[0]!.n;
/** Moves a booking to now, which the booking rules would not allow. */
const makeCurrent = (id: string, offset = "0") =>
  t.admin("update public.appointments set starts_at = now() + $2::interval, ends_at = now() + $2::interval + interval '20 minutes' where id = $1", [id, offset]);

beforeEach(async () => {
  t = await TestDatabase.create();
  [owner, reception, doctor, secondDoctor, billing, otherOwner, admin] = await Promise.all(
    ["owner", "r", "d", "d2", "b", "other", "admin"].map((name) => t.createUser(`${name}@example.test`)),
  ) as [string, string, string, string, string, string, string];
  await t.admin("insert into public.platform_admins (user_id) values ($1)", [admin]);
  t.secondStepDone.add(admin);
  clinic = await t.createClinic(owner, "clinic-a");
  otherClinic = await t.createClinic(otherOwner, "clinic-b", true);
  await t.addMember(owner, clinic, reception, "r@example.test", "receptionist");
  await t.addMember(owner, clinic, doctor, "d@example.test", "doctor");
  await t.addMember(owner, clinic, secondDoctor, "d2@example.test", "doctor");
  await t.addMember(owner, clinic, billing, "b@example.test", "billing_staff");
  patient = await t.registerPatient(reception, clinic, "Ayesha Khan");
  secondPatient = await t.registerPatient(reception, clinic, "Bilal Ahmed");
  service = await saveService(owner, "Consultation", 20, [doctor, secondDoctor]);
  await setHours(owner, HOURS);
  await setHours(owner, HOURS, secondDoctor);
  // At least two days ahead, so every slot is in the future.
  const [row] = await t.admin<{ day: string }>("select to_char(d, 'YYYY-MM-DD') as day from generate_series(current_date + 2, current_date + 8, interval '1 day') d where extract(dow from d) = 1");
  monday = row!.day;
});

describe("services and hours", () => {
  it("are managed by permission, and doctors manage only their own hours", async () => {
    await expect(saveService(reception, "X-ray", 20, [])).rejects.toThrow(/FORBIDDEN/);
    await expect(saveService(otherOwner, "X-ray", 20, [])).rejects.toThrow(/FORBIDDEN/);
    await expect(saveService(owner, "consultation", 20, [])).rejects.toThrow(/SERVICE_NAME_TAKEN/);
    await setHours(doctor, HOURS);
    await expect(setHours(doctor, HOURS, secondDoctor)).rejects.toThrow(/FORBIDDEN/);
    await expect(setHours(reception, HOURS)).rejects.toThrow(/FORBIDDEN/);
    await expect(setHours(otherOwner, HOURS, doctor, otherClinic)).rejects.toThrow(/DOCTOR_UNAVAILABLE/);
    await expect(t.as(owner, "insert into public.services (clinic_id, name, duration_minutes, fee_minor) values ($1, 'X', 10, 0)", [clinic])).rejects.toThrow(/permission denied/);
  });

  it("refuse overlapping hours and keep the old ones", async () => {
    await expect(setHours(owner, [{ weekday: 1, start: "09:00", end: "11:00" }, { weekday: 1, start: "10:59", end: "12:00" }])).rejects.toThrow(/HOURS_OVERLAP/);
    expect(await t.as(reception, "select 1 from public.doctor_availability where doctor_id = $1", [doctor])).toHaveLength(2);
  });

  it("lapsed clinics cannot change them", async () => {
    await t.admin("update public.subscriptions set starts_at = now() - interval '9 days', expires_at = now() - interval '1 day'");
    await expect(setHours(doctor, HOURS)).rejects.toThrow(/CLINIC_READ_ONLY/);
    await expect(book(reception, await at("09:00"))).rejects.toThrow(/CLINIC_READ_ONLY/);
  });
});

describe("free times", () => {
  it("respect breaks and only offer visits that fit", async () => {
    expect(await slots()).toEqual(["Mon 09:00", "Mon 09:20", "Mon 09:40", "Mon 11:00", "Mon 11:20", "Mon 11:40"]);
    await saveService(owner, "Consultation", 25, [doctor], service);
    expect(await slots()).toEqual(["Mon 09:00", "Mon 09:25", "Mon 11:00", "Mon 11:25"]);
  });

  it("follow on from bookings of another length", async () => {
    const long = await saveService(owner, "Long visit", 30, [doctor]);
    await book(reception, await at("09:00"), { serviceId: long });
    expect((await slots()).slice(0, 2)).toEqual(["Mon 09:30", "Mon 11:00"]);
  });

  it("follow leave, holidays and extra hours", async () => {
    await except(doctor, "leave", `${monday} 09:00`, `${monday} 09:30`);
    expect((await slots())[0]).toBe("Mon 09:30");
    await except(owner, "holiday", `${monday} 00:00`, `${monday} 23:59`, null);
    expect(await slots()).toEqual([]);
    await except(owner, "extra_hours", `${monday} 09:00`, `${monday} 10:00`);
    expect(await slots()).toEqual(["Mon 09:30"]);
    const [holiday] = await t.as<{ id: string }>(owner, "select id from public.availability_exceptions where kind = 'holiday'");
    await expect(t.as(doctor, "select public.remove_availability_exception($1, $2)", [clinic, holiday!.id])).rejects.toThrow(/FORBIDDEN/);
    await t.as(owner, "select public.remove_availability_exception($1, $2)", [clinic, holiday!.id]);
    expect(await slots()).toContain("Mon 11:00");
    await expect(except(doctor, "holiday", `${monday} 00:00`, `${monday} 10:00`, null)).rejects.toThrow(/FORBIDDEN/);
    await expect(except(doctor, "leave", `${monday} 00:00`, `${monday} 10:00`, secondDoctor)).rejects.toThrow(/FORBIDDEN/);
  });

  it("cross midnight without a break", async () => {
    await setHours(owner, [{ weekday: 1, start: "23:30", end: "24:00" }, { weekday: 2, start: "00:00", end: "00:30" }]);
    expect(await slots(2)).toEqual(["Mon 23:30", "Mon 23:50", "Tue 00:10"]);
    await book(reception, await at("23:50"));
    expect(await slots(2)).toEqual(["Mon 23:30", "Tue 00:10"]);
  });

  it("use the clinic's timezone, including when clocks change", async () => {
    await t.admin("update public.clinics set timezone = 'America/New_York' where id = $1", [clinic]);
    expect(await book(reception, await at("09:00", 0, "America/New_York"))).toBeTruthy();
    // The Mondays on either side of the change on 14 March 2027.
    const utc = async (day: string) => (await t.as<{ time: string }>(reception, "select to_char(slot_start at time zone 'UTC', 'HH24:MI') as time from public.get_open_slots($1, $2, $3, $4::date, 1) limit 1", [clinic, doctor, service, day]))[0]?.time;
    if (monday < "2027-03-01") expect([await utc("2027-03-08"), await utc("2027-03-15")]).toEqual(["14:00", "13:00"]);
  });

  it("never include the past", async () => {
    expect(await slots(1, "2020-01-06")).toEqual([]);
    await expect(book(reception, "2020-01-06T04:00:00Z")).rejects.toThrow(/TIME_PASSED/);
  });

  it("are hidden from other clinics", async () => {
    await expect(slots(1, monday, null, otherOwner)).rejects.toThrow(/FORBIDDEN/);
    await expect(slots(1, monday, null, admin)).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("booking", () => {
  it("gives a contested time to exactly one request, every time", async () => {
    for (const time of ["09:00", "09:20", "09:40", "11:00", "11:20"]) {
      const startsAt = await at(time);
      const results = await Promise.allSettled([book(reception, startsAt), book(doctor, startsAt, { patientId: secondPatient }), book(owner, startsAt)]);
      expect(results.filter(({ status }) => status === "fulfilled"), time).toHaveLength(1);
      for (const result of results) if (result.status === "rejected") expect(String(result.reason)).toMatch(/SLOT_UNAVAILABLE/);
    }
    expect(await t.admin("select 1 from public.appointments")).toHaveLength(5);
  });

  it("is protected by the table itself, not only by the function", async () => {
    await book(reception, await at("09:00"));
    const copy = (status: string, shift: string) => t.admin(
      `insert into public.appointments (clinic_id, patient_id, doctor_id, service_id, starts_at, ends_at, status, idempotency_key, created_by)
       select clinic_id, patient_id, doctor_id, service_id, starts_at + $2::interval, ends_at + $2::interval, $1, gen_random_uuid(), created_by from public.appointments limit 1`, [status, shift]);
    await expect(copy("pending", "19 minutes")).rejects.toThrow(/appointments_no_doctor_overlap/);
    await copy("cancelled", "19 minutes");
    await copy("confirmed", "20 minutes");
    await expect(t.as(owner, "insert into public.appointments (clinic_id) values ($1)", [clinic])).rejects.toThrow(/permission denied/);
    await expect(t.as(owner, "update public.appointments set status = 'completed'")).rejects.toThrow(/permission denied/);
  });

  it("allows the same time with another doctor", async () => {
    await book(reception, await at("09:00"));
    await book(reception, await at("09:00"), { doctorId: secondDoctor });
  });

  it("returns the first booking when a request is repeated", async () => {
    const key = randomUUID();
    const first = await book(reception, await at("09:00"), { key });
    expect(await book(reception, await at("09:00"), { key })).toBe(first);
    expect(await t.admin("select 1 from public.appointment_status_history")).toHaveLength(1);
  });

  it("refuses times outside hours, across a break, and unsuitable people or services", async () => {
    await expect(book(reception, await at("08:50"))).rejects.toThrow(/OUTSIDE_HOURS/);
    await expect(book(reception, await at("09:50"))).rejects.toThrow(/OUTSIDE_HOURS/);
    await expect(book(reception, await at("09:00", 1))).rejects.toThrow(/OUTSIDE_HOURS/);
    const unassigned = await saveService(owner, "Procedure", 20, [secondDoctor]);
    await expect(book(reception, await at("09:00"), { serviceId: unassigned })).rejects.toThrow(/SERVICE_UNAVAILABLE/);
    await expect(book(reception, await at("09:00"), { doctorId: reception })).rejects.toThrow(/DOCTOR_UNAVAILABLE/);
    await t.as(reception, "update public.patients set status = 'archived' where id = $1", [patient]);
    await expect(book(reception, await at("09:00"))).rejects.toThrow(/PATIENT_NOT_ACTIVE/);
    await t.as(owner, "select public.update_member($1, $2, $3, 'suspended')", [clinic, await t.memberId(clinic, doctor), await t.roleId("doctor")]);
    await expect(book(reception, await at("09:00"), { patientId: secondPatient })).rejects.toThrow(/DOCTOR_UNAVAILABLE/);
  });

  it("is closed to billing staff, other clinics and platform admins", async () => {
    const startsAt = await at("09:00");
    for (const actor of [billing, otherOwner, admin]) await expect(book(actor, startsAt)).rejects.toThrow(/FORBIDDEN/);
    await expect(book(otherOwner, startsAt, { clinicId: otherClinic })).rejects.toThrow(/PATIENT_NOT_FOUND/);
    const id = await book(reception, startsAt);
    for (const actor of [otherOwner, admin]) {
      for (const table of ["appointments", "appointment_status_history", "services", "doctor_services", "doctor_availability"]) {
        expect(await t.as(actor, `select id from public.${table}`), table).toEqual([]);
      }
      await expect(setStatus(actor, id, "cancelled")).rejects.toThrow(/FORBIDDEN/);
    }
    await expect(t.as(otherOwner, "select public.change_appointment_status($1, $2, 'cancelled', null)", [otherClinic, id])).rejects.toThrow(/APPOINTMENT_NOT_FOUND/);
  });

  it("repeats weekly and reports each date that could not be booked", async () => {
    await book(reception, await at("09:00", 7), { patientId: secondPatient });
    await except(owner, "leave", `${(await at("00:00", 14)).slice(0, 10)} 00:00`, (await at("23:00", 14)).slice(0, 10) + " 23:00");
    const key = randomUUID();
    const series = async () => t.as<{ occurrence_start: Date; appointment_id: string | null; problem: string | null }>(reception,
      "select * from public.book_appointment_series($1, $2, $3, $4, $5, null, $6, 1, 4)", [clinic, patient, doctor, service, await at("09:00"), key]);
    const first = await series();
    expect(first.map((row) => row.problem)).toEqual([null, "SLOT_UNAVAILABLE", "OUTSIDE_HOURS", null]);
    expect(first.map((row) => row.occurrence_start.toISOString())).toEqual(await Promise.all([0, 7, 14, 21].map((days) => at("09:00", days))));
    expect((await series()).map((row) => row.appointment_id)).toEqual(first.map((row) => row.appointment_id));
  });
});

describe("rescheduling", () => {
  const move = (actor: string, id: string, startsAt: string) => t.as(actor, "select public.reschedule_appointment($1, $2, $3, 'Asked to move')", [clinic, id, startsAt]);

  it("keeps the appointment and records both times", async () => {
    const [from, to] = [await at("09:00"), await at("11:00")];
    const id = await book(reception, from);
    expect(await slots(1, monday, id)).toContain("Mon 09:00");
    await move(reception, id, to);
    const rows = await t.as<{ old_starts_at: Date; new_starts_at: Date; reason: string; actor_id: string }>(reception, "select * from public.appointment_status_history where old_starts_at is not null");
    expect(rows).toHaveLength(1);
    expect([rows[0]!.old_starts_at.toISOString(), rows[0]!.new_starts_at.toISOString(), rows[0]!.reason, rows[0]!.actor_id]).toEqual([from, to, "Asked to move", reception]);
    await expect(t.admin("update public.appointment_status_history set reason = 'x'")).rejects.toThrow(/append-only/);
  });

  it("refuses a taken time, closed hours and finished appointments", async () => {
    const id = await book(reception, await at("09:00"));
    await book(reception, await at("09:20"), { patientId: secondPatient });
    await expect(move(reception, id, await at("09:20"))).rejects.toThrow(/SLOT_UNAVAILABLE/);
    await expect(move(reception, id, await at("10:20"))).rejects.toThrow(/OUTSIDE_HOURS/);
    await expect(move(billing, id, await at("11:00"))).rejects.toThrow(/FORBIDDEN/);
    await setStatus(reception, id, "cancelled");
    await expect(move(reception, id, await at("11:00"))).rejects.toThrow(/STATUS_NOT_ALLOWED/);
  });

  it("closing the clinic counts the appointments affected and keeps them", async () => {
    const id = await book(reception, await at("09:00"));
    expect(await except(owner, "holiday", `${monday} 00:00`, `${monday} 23:59`, null)).toBe(1);
    expect(await statusOf(id)).toBe("confirmed");
  });
});

describe("status changes", () => {
  it("follow the allowed order and free a cancelled time", async () => {
    const id = await book(reception, await at("09:00"));
    for (const status of ["pending", "in_progress", "completed", "confirmed", "nonsense"]) await expect(setStatus(reception, id, status), status).rejects.toThrow(/STATUS_NOT_ALLOWED/);
    await expect(setStatus(reception, id, "no_show")).rejects.toThrow(/TOO_EARLY/);
    await expect(setStatus(reception, id, "checked_in")).rejects.toThrow(/NOT_TODAY/);
    await setStatus(reception, id, "cancelled", "Feeling better");
    await expect(setStatus(reception, id, "confirmed")).rejects.toThrow(/STATUS_NOT_ALLOWED/);
    await book(reception, await at("09:00"), { patientId: secondPatient });
  });

  it("a missed appointment can be marked once its time has come", async () => {
    const id = await book(reception, await at("09:00"));
    await makeCurrent(id, "-1 hour");
    await setStatus(reception, id, "no_show");
    expect(await statusOf(id)).toBe("no_show");
  });
});

describe("waiting queue", () => {
  const walkIn = async (actor: string, patientId: string, doctorId = doctor) =>
    (await t.as<{ token: number }>(actor, "select public.add_walk_in($1, $2, $3, false) as token", [clinic, patientId, doctorId]))[0]!.token;
  const entries = () => t.as<{ id: string; token_number: number; status: string; appointment_id: string | null }>(reception, "select id, token_number, status, appointment_id from public.waiting_queue order by doctor_id = $1 desc, token_number", [doctor]);
  const update = (actor: string, id: string, status: string) => t.as(actor, "select public.update_queue_entry($1, $2, $3)", [clinic, id, status]);

  it("numbers walk-ins and check-ins per doctor", async () => {
    const id = await book(reception, await at("09:00"));
    await makeCurrent(id);
    expect(await walkIn(reception, secondPatient)).toBe(1);
    await setStatus(reception, id, "checked_in");
    expect(await walkIn(reception, secondPatient, secondDoctor)).toBe(1);
    await expect(walkIn(reception, secondPatient)).rejects.toThrow(/ALREADY_IN_QUEUE/);
    expect((await entries()).map((entry) => [entry.token_number, entry.appointment_id])).toEqual([[1, null], [2, id], [1, null]]);
  });

  it("keeps an appointment and its token in step, whichever is changed", async () => {
    const id = await book(reception, await at("09:00"));
    await makeCurrent(id);
    await setStatus(reception, id, "checked_in");
    const [entry] = await entries();
    await update(reception, entry!.id, "called");
    expect(await statusOf(id)).toBe("checked_in");
    await update(doctor, entry!.id, "in_progress");
    expect(await statusOf(id)).toBe("in_progress");
    await setStatus(doctor, id, "completed");
    expect((await entries())[0]!.status).toBe("completed");
    await expect(update(doctor, entry!.id, "waiting")).rejects.toThrow(/STATUS_NOT_ALLOWED/);
  });

  it("someone who leaves is removed from both, and may return as a walk-in", async () => {
    const id = await book(reception, await at("09:00"));
    await makeCurrent(id);
    await setStatus(reception, id, "checked_in");
    await update(reception, (await entries())[0]!.id, "left");
    expect(await statusOf(id)).toBe("cancelled");
    expect(await walkIn(reception, patient)).toBe(2);
  });

  it("is closed to other roles and clinics", async () => {
    await walkIn(reception, patient);
    const [entry] = await entries();
    for (const actor of [billing, otherOwner, admin]) {
      await expect(walkIn(actor, secondPatient)).rejects.toThrow(/FORBIDDEN/);
      await expect(update(actor, entry!.id, "called")).rejects.toThrow(/FORBIDDEN/);
    }
    for (const actor of [otherOwner, admin]) expect(await t.as(actor, "select id from public.waiting_queue")).toEqual([]);
    await expect(walkIn(reception, patient, reception)).rejects.toThrow(/DOCTOR_UNAVAILABLE/);
  });
});
