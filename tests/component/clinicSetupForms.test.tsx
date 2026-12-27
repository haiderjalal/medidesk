// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { saveLocationAction, setClinicSpecialtiesAction } from "@/features/clinics/actions/setup.actions";
import { LocationForm } from "@/features/clinics/components/LocationForm";
import { SpecialtiesForm } from "@/features/clinics/components/SpecialtiesForm";
import { saveDoctorProfileAction } from "@/features/staff/actions/doctorProfile.actions";
import { DoctorProfileForm } from "@/features/staff/components/DoctorProfileForm";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/clinics/actions/setup.actions", () => ({ saveLocationAction: vi.fn(), setClinicSpecialtiesAction: vi.fn() }));
vi.mock("@/features/staff/actions/doctorProfile.actions", () => ({ saveDoctorProfileAction: vi.fn() }));

const CLINIC = "11111111-1111-4111-8111-111111111111";
const A = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";
const specialties = [{ id: A, name: "Cardiology" }, { id: B, name: "Dentistry" }];
const ok = { success: true as const, data: undefined };

beforeEach(() => {
  vi.mocked(saveLocationAction).mockResolvedValue(ok);
  vi.mocked(setClinicSpecialtiesAction).mockResolvedValue(ok);
  vi.mocked(saveDoctorProfileAction).mockResolvedValue(ok);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("specialties: shows the saved choice and submits the changed set", async () => {
  const user = userEvent.setup();
  render(<SpecialtiesForm specialties={specialties} values={{ clinicId: CLINIC, specialtyIds: [A] }} isDisabled={false} />);
  expect(screen.getByLabelText<HTMLInputElement>("Cardiology").checked).toBe(true);
  await user.click(screen.getByLabelText("Cardiology"));
  await user.click(screen.getByLabelText("Dentistry"));
  await user.click(screen.getByRole("button", { name: "Save specialties" }));
  expect(await screen.findByText("Specialties saved.")).toBeTruthy();
  expect(setClinicSpecialtiesAction).toHaveBeenCalledWith({ clinicId: CLINIC, specialtyIds: [B] });
});

it("specialties: can be cleared, and cannot be changed without permission", async () => {
  const user = userEvent.setup();
  const values = { clinicId: CLINIC, specialtyIds: [A] };
  const { unmount } = render(<SpecialtiesForm specialties={specialties} values={values} isDisabled={false} />);
  await user.click(screen.getByLabelText("Cardiology"));
  await user.click(screen.getByRole("button", { name: "Save specialties" }));
  await screen.findByText("Specialties saved.");
  expect(setClinicSpecialtiesAction).toHaveBeenCalledWith({ clinicId: CLINIC, specialtyIds: [] });
  unmount();
  render(<SpecialtiesForm specialties={specialties} values={values} isDisabled />);
  await user.click(screen.getByRole("button", { name: "Save specialties" }));
  expect(setClinicSpecialtiesAction).toHaveBeenCalledTimes(1);
});

it("locations: validates before calling the server, then clears after adding", async () => {
  const user = userEvent.setup();
  render(<LocationForm values={{ clinicId: CLINIC, locationId: null, name: "", address: "", phone: "", active: true }} />);
  await user.type(screen.getByLabelText("Phone (optional)"), "abc");
  await user.click(screen.getByRole("button", { name: "Add location" }));
  expect(await screen.findByText("Please enter a name.")).toBeTruthy();
  expect(screen.getByText("Please enter a valid phone number.")).toBeTruthy();
  expect(saveLocationAction).not.toHaveBeenCalled();
  await user.clear(screen.getByLabelText("Phone (optional)"));
  await user.type(screen.getByLabelText("Name"), "Gulberg branch");
  await user.click(screen.getByRole("button", { name: "Add location" }));
  expect(await screen.findByText("Location saved.")).toBeTruthy();
  expect(saveLocationAction).toHaveBeenCalledWith({ clinicId: CLINIC, locationId: null, name: "Gulberg branch", address: "", phone: "", active: true });
  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("");
});

it("doctor details: submits every field and shows a server refusal", async () => {
  const user = userEvent.setup();
  vi.mocked(saveDoctorProfileAction).mockResolvedValueOnce({ success: false, code: "CLINIC_READ_ONLY", message: "This clinic is read-only." });
  render(<DoctorProfileForm specialties={specialties} isDisabled={false} values={{ clinicId: CLINIC, memberId: B, active: false, specialtyId: "", registrationNumber: "", qualifications: "" }} />);
  await user.click(screen.getByLabelText("Sees patients at this clinic"));
  await user.selectOptions(screen.getByLabelText("Specialty"), "Cardiology");
  await user.type(screen.getByLabelText("Registration number"), "12345-P");
  await user.click(screen.getByRole("button", { name: "Save doctor details" }));
  expect(await screen.findByText("This clinic is read-only.")).toBeTruthy();
  expect(screen.queryByText("Doctor details saved.")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Save doctor details" }));
  expect(await screen.findByText("Doctor details saved.")).toBeTruthy();
  expect(saveDoctorProfileAction).toHaveBeenLastCalledWith({ clinicId: CLINIC, memberId: B, active: true, specialtyId: A, registrationNumber: "12345-P", qualifications: "" });
});
