import { expect, it } from "vitest";

import { getClinicNav } from "@/config/navigation";
import { getSpecialtyStyle } from "@/config/specialties";
import { findActiveItem } from "@/components/layout/NavLinks";
import { formatToday, getDaysLeft, getGreeting } from "@/lib/dates/format";

const KARACHI = "Asia/Karachi"; // UTC+5

it("greets by the clinic's clock, not the server's", () => {
  expect(getGreeting(KARACHI, new Date("2026-12-27T00:00:00Z"))).toBe("Good morning");
  expect(getGreeting(KARACHI, new Date("2026-12-27T07:00:00Z"))).toBe("Good afternoon");
  expect(getGreeting(KARACHI, new Date("2026-12-27T12:00:00Z"))).toBe("Good evening");
  expect(getGreeting(KARACHI, new Date("2026-12-26T19:30:00Z"))).toBe("Good evening");
  expect(formatToday(KARACHI, new Date("2026-12-26T20:00:00Z"))).toContain("27 December 2026");
});

it("counts days left, never below zero", () => {
  const now = new Date("2026-12-27T00:00:00Z");
  expect(getDaysLeft("2027-01-10T00:00:00Z", now)).toBe(14);
  expect(getDaysLeft("2026-12-27T01:00:00Z", now)).toBe(1);
  expect(getDaysLeft("2026-12-01T00:00:00Z", now)).toBe(0);
});

it("gives every specialty its own colour, and unknown ones a fallback", () => {
  const names = ["General medicine", "Dentistry", "Dermatology", "Gynecology", "Pediatrics", "Cardiology", "Ophthalmology", "Physiotherapy", "Orthopedics", "Psychiatry", "ENT", "Neurology", "Other"];
  expect(new Set(names.map((name) => getSpecialtyStyle(name).accent)).size).toBe(names.length);
});

it("navigation shows only permitted pages and highlights the closest match", () => {
  const items = getClinicNav(new Set(["audit.read"]), false);
  expect(items.map(({ label }) => label)).toEqual(["Dashboard", "Clinic details", "Locations", "Services", "Working hours", "Specialties", "Audit log", "Record access"]);
  expect(findActiveItem(items, "/app/settings/locations")?.label).toBe("Locations");
  expect(findActiveItem(items, "/app/settings")?.label).toBe("Clinic details");
});
