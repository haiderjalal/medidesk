// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { registerPatientAction, revealIdentifierAction, searchPatientsAction } from "@/features/patients/actions/patient.actions";
import { IdentifierValue } from "@/features/patients/components/IdentifierValue";
import { PatientDirectory } from "@/features/patients/components/PatientDirectory";
import { PatientForm } from "@/features/patients/components/PatientForm";
import type { PatientSummary } from "@/features/patients/repositories/patient.repository";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("@/features/patients/actions/patient.actions", () => ({
  registerPatientAction: vi.fn(), updatePatientAction: vi.fn(), revealIdentifierAction: vi.fn(), searchPatientsAction: vi.fn(),
}));

const CLINIC = "11111111-1111-4111-8111-111111111111";
const PATIENT = "22222222-2222-4222-8222-222222222222";
const blank = { clinicId: CLINIC, fullName: "", gender: "unknown" as const, dateOfBirth: "", dobIsEstimated: false, phone: "", email: "", address: "", city: "", cnic: "", confirmDuplicate: false };
const candidate = { id: PATIENT, patient_number: "P-000001", full_name: "Sana Malik", date_of_birth: null, phone_e164: "+923001234567", status: "active" as const };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("registration stops at a possible duplicate, then continues only when told to", async () => {
  const user = userEvent.setup();
  vi.mocked(registerPatientAction)
    .mockResolvedValueOnce({ success: true, data: { status: "duplicates", candidates: [{ ...candidate, matched_on: "phone" }] } })
    .mockResolvedValueOnce({ success: true, data: { status: "registered", patientId: PATIENT } });
  render(<PatientForm values={blank} />);
  await user.type(screen.getByLabelText("Full name"), "Sana Malik");
  await user.type(screen.getByLabelText("Phone (optional)"), "0300 1234567");
  await user.click(screen.getByRole("button", { name: "Register patient" }));
  expect(await screen.findByText("Same phone")).toBeTruthy();
  expect(push).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: /register anyway/ }));
  await waitFor(() => expect(push).toHaveBeenCalledWith(`/app/patients/${PATIENT}`));
  const sent = vi.mocked(registerPatientAction).mock.calls.map(([input]) => input);
  expect(sent).toEqual([
    expect.objectContaining({ phone: "+923001234567", confirmDuplicate: false }), expect.objectContaining({ confirmDuplicate: true }),
  ]);
});

it("registration never offers to repeat a CNIC, and checks again after an edit", async () => {
  const user = userEvent.setup();
  vi.mocked(registerPatientAction).mockResolvedValue({ success: true, data: { status: "duplicates", candidates: [{ ...candidate, matched_on: "cnic" }] } });
  render(<PatientForm values={{ ...blank, fullName: "Sana" }} />);
  await user.click(screen.getByRole("button", { name: "Register patient" }));
  expect(await screen.findByText("This CNIC is already registered")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /register anyway/ })).toBeNull();
  await user.type(screen.getByLabelText("Full name"), "x");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("an age fills in an estimated birth date", async () => {
  const user = userEvent.setup();
  render(<PatientForm values={blank} />);
  await user.type(screen.getByLabelText("Or age in years"), "40");
  expect(screen.getByLabelText<HTMLInputElement>("Birth date (optional)").value.slice(0, 4)).toBe(String(new Date().getUTCFullYear() - 40));
  expect(screen.getByLabelText<HTMLInputElement>("The birth date is an estimate").checked).toBe(true);
});

it("an ID number stays hidden until asked for", async () => {
  const user = userEvent.setup();
  vi.mocked(revealIdentifierAction).mockResolvedValue({ success: true, data: "3520112345671" });
  render(<IdentifierValue label="CNIC" lastFour="5671" item={{ clinicId: CLINIC, patientId: PATIENT, itemId: PATIENT }} />);
  expect(screen.getByText("•••• 5671")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Show full CNIC" }));
  expect(await screen.findByText("35201-1234567-1")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Hide CNIC" }));
  expect(screen.queryByText("35201-1234567-1")).toBeNull();
});

it("the directory shows only the answer to the latest search", async () => {
  const user = userEvent.setup();
  const patient = (full_name: string): PatientSummary => ({ ...candidate, full_name, gender: "female", dob_is_estimated: false, city: null });
  let answerFirst: (value: Awaited<ReturnType<typeof searchPatientsAction>>) => void = () => undefined;
  vi.mocked(searchPatientsAction)
    .mockImplementationOnce(() => new Promise((resolve) => { answerFirst = resolve; }))
    .mockResolvedValueOnce({ success: true, data: { patients: [patient("Newer answer")], total: 1 } });
  render(<PatientDirectory clinicId={CLINIC} today="2026-12-27" pageSize={20} initial={{ patients: [], total: 0 }} />);
  await user.type(screen.getByLabelText("Find a patient"), "a");
  await waitFor(() => expect(searchPatientsAction).toHaveBeenCalledTimes(1));
  await user.type(screen.getByLabelText("Find a patient"), "b");
  expect(await screen.findByText("Newer answer")).toBeTruthy();
  answerFirst({ success: true, data: { patients: [patient("Older answer")], total: 1 } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.queryByText("Older answer")).toBeNull();
});
