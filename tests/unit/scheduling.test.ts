import { describe, expect, it } from "vitest";

import { layoutLanes } from "@/features/appointments/calendarLayout";
import { getNextStatuses } from "@/features/appointments/status";
import { exceptionSchema, hoursRowSchema } from "@/features/availability/schemas/availabilitySchemas";
import { addDays, addMonths, getLocalParts, isCalendarDay, startOfDay, startOfWeek } from "@/lib/dates/calendar";
import { formatMoney, parseMoney, toMoneyInput } from "@/lib/money";

const ID = "11111111-1111-4111-8111-111111111111";

describe("money", () => {
  it.each([["1500", 150000], ["1,500.5", 150050], ["0.07", 7], ["1.15", 115], ["19.99", 1999], [" 0 ", 0]])("%s is %i paisa", (text, minor) => expect(parseMoney(text)).toBe(minor));
  it.each(["", "-5", "1.234", "abc", "1e5", "1.", "9999999999"])("rejects '%s'", (text) => expect(parseMoney(text)).toBeNull());
  it("reads back what it writes", () => {
    for (const minor of [0, 7, 150000, 150050, 1999]) expect(parseMoney(toMoneyInput(minor))).toBe(minor);
    expect([formatMoney(150000), formatMoney(150050)]).toEqual(["Rs 1,500", "Rs 1,500.50"]);
  });
});

describe("calendar days", () => {
  it("move across months, leap years and years", () => {
    expect([addDays("2026-12-31", 1), addDays("2028-02-28", 1), addDays("2026-03-01", -1)]).toEqual(["2027-01-01", "2028-02-29", "2026-02-28"]);
    expect([addMonths("2026-12-27", 1), addMonths("2026-01-31", 1), addMonths("2026-01-31", -1)]).toEqual(["2027-01-01", "2026-02-01", "2025-12-01"]);
    expect([startOfWeek("2026-12-27"), startOfWeek("2026-12-28")]).toEqual(["2026-12-21", "2026-12-28"]);
  });
  it("reject anything that is not a date", () => {
    expect(["2026-12-27", "2026-02-30", "27-12-2026", "", undefined, "2026-12-27' or 1"].map(isCalendarDay)).toEqual([true, false, false, false, false, false]);
  });
  it.each([
    ["2026-12-27", "Asia/Karachi", "2026-12-26T19:00:00.000Z"], ["2026-12-27", "UTC", "2026-12-27T00:00:00.000Z"],
    ["2027-03-14", "America/New_York", "2027-03-14T05:00:00.000Z"], ["2027-03-15", "America/New_York", "2027-03-15T04:00:00.000Z"],
    ["2027-11-08", "America/New_York", "2027-11-08T05:00:00.000Z"],
  ])("%s in %s starts at %s", (day, zone, instant) => expect(startOfDay(day, zone)).toBe(instant));
  it("place an instant on the clinic's day", () => {
    expect(getLocalParts("2026-12-27T19:30:00Z", "Asia/Karachi")).toEqual({ day: "2026-12-28", minutes: 30 });
  });
});

describe("calendar lanes", () => {
  it("place overlapping items side by side, and let the rest use the full width", () => {
    const placed = layoutLanes([{ id: "a", start: 0, end: 60 }, { id: "b", start: 30, end: 50 }, { id: "c", start: 50, end: 70 }, { id: "d", start: 70, end: 90 }]);
    expect(Object.fromEntries(placed)).toEqual({ a: { lane: 0, lanes: 2 }, b: { lane: 1, lanes: 2 }, c: { lane: 1, lanes: 2 }, d: { lane: 0, lanes: 1 } });
  });
});

describe("working hours input", () => {
  const row = (start: string, end: string) => hoursRowSchema.safeParse({ weekday: 1, start, end, locationId: null }).success;
  it("needs an end after the start, except at midnight", () => expect([row("09:00", "13:00"), row("20:00", "00:00"), row("20:00", "01:00"), row("09:00", "09:00"), row("", "10:00")]).toEqual([true, true, false, false, false]));
  it("checks leave and extra hours", () => {
    const check = (change: object) => exceptionSchema.safeParse({ clinicId: ID, doctorId: ID, kind: "leave", firstDay: "2027-01-01", lastDay: "2027-01-02", allDay: true, startTime: "", endTime: "", note: "", ...change }).success;
    expect([check({}), check({ lastDay: "2026-12-31" }), check({ kind: "extra_hours" }), check({ allDay: false }), check({ allDay: false, startTime: "18:00", endTime: "09:00" }), check({ allDay: false, lastDay: "2027-01-01", startTime: "18:00", endTime: "09:00" })])
      .toEqual([true, false, false, false, true, false]);
  });
});

it("offers check-in only on the day, and a no-show only after the start", () => {
  const now = new Date("2026-12-27T10:00:00Z");
  const next = (startsAt: string, isToday: boolean) => getNextStatuses({ status: "confirmed", startsAt }, isToday, now);
  expect(next("2026-12-27T11:00:00Z", true)).toEqual(["checked_in", "cancelled"]);
  expect(next("2026-12-27T09:00:00Z", true)).toEqual(["checked_in", "no_show", "cancelled"]);
  expect(next("2026-12-28T09:00:00Z", false)).toEqual(["cancelled"]);
  expect(getNextStatuses({ status: "completed", startsAt: "2026-12-27T09:00:00Z" }, true, now)).toEqual([]);
});
