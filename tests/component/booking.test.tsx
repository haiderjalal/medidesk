// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { bookAppointmentAction, listOpenSlotsAction } from "@/features/appointments/actions/appointment.actions";
import { BookingForm } from "@/features/appointments/components/BookingForm";
import { saveDoctorHoursAction } from "@/features/availability/actions/availability.actions";
import { WeeklyHoursForm } from "@/features/availability/components/WeeklyHoursForm";
import { saveServiceAction } from "@/features/services/actions/service.actions";
import { ServiceForm } from "@/features/services/components/ServiceForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("@/features/appointments/actions/appointment.actions", () => ({ bookAppointmentAction: vi.fn(), listOpenSlotsAction: vi.fn() }));
vi.mock("@/features/patients/actions/patient.actions", () => ({ searchPatientsAction: vi.fn() }));
vi.mock("@/features/availability/actions/availability.actions", () => ({ saveDoctorHoursAction: vi.fn() }));
vi.mock("@/features/services/actions/service.actions", () => ({ saveServiceAction: vi.fn() }));

const CLINIC = "11111111-1111-4111-8111-111111111111";
const DOCTOR = "22222222-2222-4222-8222-222222222222";
const SERVICE = "33333333-3333-4333-8333-333333333333";
const PATIENT = "44444444-4444-4444-8444-444444444444";
const [FIRST, SECOND] = ["2026-12-28T04:00:00+00:00", "2026-12-28T04:20:00+00:00"];
const ok = { success: true as const, data: undefined };

const renderBooking = () => render(
  <BookingForm clinicId={CLINIC} timezone="Asia/Karachi" today="2026-12-27" doctors={[{ id: DOCTOR, name: "Dr Sample", services: [{ id: SERVICE, label: "Consultation" }] }]} initialPatient={{ id: PATIENT, name: "Sana Malik", number: "P-000001" }} />,
);

beforeEach(() => {
  vi.mocked(listOpenSlotsAction).mockResolvedValue({ success: true, data: [FIRST, SECOND] });
  vi.mocked(saveDoctorHoursAction).mockResolvedValue(ok);
  vi.mocked(saveServiceAction).mockResolvedValue(ok);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("books the chosen time, shown in the clinic's timezone", async () => {
  const user = userEvent.setup();
  vi.mocked(bookAppointmentAction).mockResolvedValue({ success: true, data: { kind: "single", appointmentId: PATIENT } });
  renderBooking();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Book appointment" }).disabled).toBe(true);
  await user.click(await screen.findByLabelText(/9:00/));
  await user.click(screen.getByRole("button", { name: "Book appointment" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith(`/app/appointments/${PATIENT}`));
  expect(bookAppointmentAction).toHaveBeenCalledWith(expect.objectContaining({ patientId: PATIENT, startsAt: FIRST, repeat: null }));
});

it("reloads the times when someone else took one", async () => {
  const user = userEvent.setup();
  vi.mocked(bookAppointmentAction).mockResolvedValue({ success: false, code: "SLOT_UNAVAILABLE", message: "Someone else has just taken this time." });
  renderBooking();
  await user.click(await screen.findByLabelText(/9:00/));
  vi.mocked(listOpenSlotsAction).mockResolvedValue({ success: true, data: [SECOND] });
  await user.click(screen.getByRole("button", { name: "Book appointment" }));
  expect(await screen.findByText(/just taken/)).toBeTruthy();
  await waitFor(() => expect(screen.queryByLabelText(/9:00/)).toBeNull());
  expect(await screen.findByLabelText(/9:20/)).toBeTruthy();
});

it("sends the same key when a lost request is repeated, and a new one for another time", async () => {
  const user = userEvent.setup();
  vi.mocked(bookAppointmentAction).mockRejectedValue(new Error("offline"));
  renderBooking();
  const submit = () => user.click(screen.getByRole("button", { name: "Book appointment" }));
  await user.click(await screen.findByLabelText(/9:00/));
  await submit();
  await screen.findByText(/will not book twice/);
  await submit();
  await waitFor(() => expect(bookAppointmentAction).toHaveBeenCalledTimes(2));
  await user.click(screen.getByLabelText(/9:20/));
  await submit();
  await waitFor(() => expect(bookAppointmentAction).toHaveBeenCalledTimes(3));
  const keys = vi.mocked(bookAppointmentAction).mock.calls.map(([input]) => (input as { requestKey: string }).requestKey);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

it("lists each date of a series that could not be booked", async () => {
  const user = userEvent.setup();
  vi.mocked(bookAppointmentAction).mockResolvedValue({ success: true, data: { kind: "series", occurrences: [
    { startsAt: FIRST, appointmentId: PATIENT, problem: null }, { startsAt: "2027-01-04T04:00:00+00:00", appointmentId: null, problem: "The doctor is not working." },
  ] } });
  renderBooking();
  await user.click(await screen.findByLabelText(/9:00/));
  await user.selectOptions(screen.getByLabelText("Repeat"), "1");
  await user.click(screen.getByRole("button", { name: "Book appointment" }));
  expect(await screen.findByText(/1 of 2 booked/)).toBeTruthy();
  expect(screen.getByText("The doctor is not working.")).toBeTruthy();
});

it("working hours cannot be saved while a period is wrong", async () => {
  const user = userEvent.setup();
  render(<WeeklyHoursForm clinicId={CLINIC} doctorId={DOCTOR} hours={[{ weekday: 1, start: "10:00", end: "09:00", locationId: null }]} locations={[]} />);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save working hours" }).disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "Remove Monday, period 1" }));
  await user.click(screen.getByRole("button", { name: "Add hours on Friday" }));
  await user.click(screen.getByRole("button", { name: "Save working hours" }));
  await screen.findByText("Working hours saved.");
  expect(saveDoctorHoursAction).toHaveBeenCalledWith({ clinicId: CLINIC, doctorId: DOCTOR, hours: [{ weekday: 5, start: "09:00", end: "13:00", locationId: null }] });
});

it("a clinic with one doctor can assign them to a service", async () => {
  const user = userEvent.setup();
  render(<ServiceForm doctors={[{ id: DOCTOR, name: "Dr Sample" }]} values={{ clinicId: CLINIC, serviceId: null, name: "", durationMinutes: "20", fee: "", active: true, doctorIds: [] }} />);
  await user.type(screen.getByLabelText("Name"), "Consultation");
  await user.type(screen.getByLabelText("Fee (Rs)"), "1500");
  await user.click(screen.getByLabelText("Dr Sample"));
  await user.click(screen.getByRole("button", { name: "Add service" }));
  await screen.findByText("Service saved.");
  expect(saveServiceAction).toHaveBeenCalledWith(expect.objectContaining({ fee: "1500", doctorIds: [DOCTOR] }));
});
