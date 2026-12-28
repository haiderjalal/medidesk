// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ConsultationEditor } from "@/features/consultations/components/ConsultationEditor";
import { PrescriptionEditor } from "@/features/prescriptions/components/PrescriptionEditor";
import { PrescriptionSheet } from "@/features/prescriptions/components/PrescriptionSheet";
import type { IssuedPrescription } from "@/features/prescriptions/repositories/prescription.repository";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
const actions = vi.hoisted(() => ({ saveNote: vi.fn(), signNote: vi.fn(), cancel: vi.fn(), choose: vi.fn(), create: vi.fn(), save: vi.fn(), sign: vi.fn(), discard: vi.fn(), saveSet: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/consultations/actions/consultation.actions", () => ({ saveNoteAction: actions.saveNote, signNoteAction: actions.signNote, cancelConsultationAction: actions.cancel, chooseTemplateAction: actions.choose }));
vi.mock("@/features/prescriptions/actions/prescription.actions", () => ({
  createPrescriptionAction: actions.create, savePrescriptionAction: actions.save, signPrescriptionAction: actions.sign, discardPrescriptionAction: actions.discard, saveSetAction: actions.saveSet,
}));

const done = (data?: unknown) => ({ success: true, data });
const EMPTY_NOTE = { note: { chief_complaint: "", subjective: "", objective: "", assessment: "", plan: "", follow_up: "" }, vitals: {}, diagnoses: [], answers: {}, procedures: [] };
const SOAP = { id: "soap", name: "SOAP note", questions: [] };
const ITEM = { medicine: "Paracetamol", strength: "500 mg", dose: "1 tablet", frequency: "Twice a day", duration: "", quantity: "", instructions: "کھانے کے بعد" };
const WARNING = { medicine: "Amoxicillin", substance: "Penicillin", severity: "severe" as const, reaction: "Rash" };

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  actions.saveNote.mockImplementation(async ({ revision }: { revision: number }) => done({ revision: revision + 1 }));
  actions.save.mockImplementation(async ({ revision }: { revision: number }) => done({ revision: revision + 1, warnings: [] }));
  actions.signNote.mockResolvedValue(done());
  actions.sign.mockResolvedValue(done());
});

const showNote = () => render(<ConsultationEditor clinicId="c" consultationId="v" revision={1} content={EMPTY_NOTE} template={SOAP} templates={[SOAP]} canSign canPrescribe hasDraftPrescription={false}>None</ConsultationEditor>);
const showEditor = (props: Partial<Parameters<typeof PrescriptionEditor>[0]> = {}) => render(
  <PrescriptionEditor clinicId="c" prescriptionId="p" consultationId="v" revision={1} advice="" items={[]} warnings={[]} medicines={[{ id: "m", name: "Paracetamol", strength: "500 mg", active: true }]} sets={[]} canSign {...props} />,
);

it("saves the last words before signing a note", async () => {
  const user = userEvent.setup();
  showNote();
  await user.type(screen.getByLabelText("Plan"), "Rest");
  await user.click(screen.getByRole("button", { name: "Sign note" }));
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Sign and finish" }));
  await waitFor(() => expect(actions.signNote).toHaveBeenCalledWith({ clinicId: "c", consultationId: "v", revision: 2 }));
  expect(actions.saveNote.mock.lastCall![0].content.note.plan).toBe("Rest");
});

it("asks before changing the template would remove answers, and saves first", async () => {
  const user = userEvent.setup();
  actions.choose.mockResolvedValue(done());
  const dental = { id: "dental", name: "Dental", questions: [{ id: "q1", label: "Tooth", type: "short" as const, required: false, options: [] }] };
  render(<ConsultationEditor clinicId="c" consultationId="v" revision={1} content={EMPTY_NOTE} template={dental} templates={[SOAP, dental]} canSign canPrescribe hasDraftPrescription={false}>None</ConsultationEditor>);
  await user.type(screen.getByLabelText("Tooth"), "36");
  await user.selectOptions(screen.getByLabelText("Template"), "soap");
  expect(actions.choose).not.toHaveBeenCalled();
  await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Change template" }));
  await waitFor(() => expect(actions.choose).toHaveBeenCalledWith({ clinicId: "c", consultationId: "v", revision: 2, templateId: "soap" }));
  expect(actions.saveNote.mock.lastCall![0].content.answers).toEqual({ q1: "36" });
});

it("does not sign a note with an impossible measurement, or when saving fails", async () => {
  const user = userEvent.setup();
  showNote();
  await user.type(screen.getByLabelText(/^Pulse/), "9");
  expect(screen.getByText("Enter 20 to 300 /min.")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Sign note" }).disabled).toBe(true);
  actions.saveNote.mockResolvedValue({ success: false, code: "DRAFT_CHANGED", message: "Changed in another tab" });
  await user.type(screen.getByLabelText(/^Pulse/), "0");
  await user.click(screen.getByRole("button", { name: "Sign note" }));
  await user.click(screen.getByRole("button", { name: "Sign and finish" }));
  expect(await screen.findByText("Changed in another tab")).toBeTruthy();
  expect(actions.signNote).not.toHaveBeenCalled();
});

it("fills in the strength when a medicine is chosen from the list, and asks for what is missing", async () => {
  const user = userEvent.setup();
  showEditor();
  await user.type(screen.getByLabelText("Medicine"), "Paracetamol 500 mg");
  expect(field("Medicine").value).toBe("Paracetamol");
  expect(field("Strength").value).toBe("500 mg");
  await user.click(screen.getByRole("button", { name: "Sign prescription" }));
  expect(await screen.findByText("Please enter the dose.")).toBeTruthy();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("shows a new allergy warning before signing and needs a reason", async () => {
  const user = userEvent.setup();
  actions.save.mockResolvedValue(done({ revision: 2, warnings: [WARNING] }));
  showEditor({ items: [{ ...ITEM, medicine: "Amoxicilli" }] });
  await user.type(screen.getByLabelText("Medicine"), "n");
  await user.click(screen.getByRole("button", { name: "Sign prescription" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  expect(dialog.getByText(/matches the recorded allergy “Penicillin”/)).toBeTruthy();
  expect((await dialog.findByRole<HTMLButtonElement>("button", { name: "Sign" })).disabled).toBe(true);
  await user.type(dialog.getByLabelText("Why it is right to prescribe this"), "Tolerated before");
  await user.click(dialog.getByRole("button", { name: "Sign" }));
  await waitFor(() => expect(actions.sign).toHaveBeenCalledWith({ clinicId: "c", prescriptionId: "p", revision: 2, allergyReason: "Tolerated before" }));
});

it("adds a saved set in place of the empty row", async () => {
  const user = userEvent.setup();
  showEditor({ sets: [{ id: "s", name: "Fever", items: [ITEM] }] });
  await user.selectOptions(screen.getByLabelText("Add a saved set"), "Fever");
  await user.click(screen.getByRole("button", { name: "Add" }));
  expect(screen.getAllByLabelText<HTMLInputElement>("Medicine").map(({ value }) => value)).toEqual(["Paracetamol"]);
});

it("prints what was signed, and marks a void one", () => {
  const signed = {
    id: "p", patient_id: "x", consultation_id: "v", doctor_id: "d", advice: "", revision: 2, items: [ITEM], warnings: [], replaces: null, replaced_by: null,
    status: "signed", number: "RX-000001", signed_at: "2026-12-28T06:00:00Z",
    issued: {
      doctor: { name: "Dr Sana Malik", qualifications: "MBBS", registration_number: "12345-P", specialty: "" }, clinic: { name: "Test Clinic", phone: "", address: "" },
      patient: { name: "Ayesha Khan", number: "P-000001", gender: "female", date_of_birth: "1990-12-29", dob_is_estimated: false }, warnings: [WARNING], allergy_reason: "Tolerated before",
    },
  } satisfies IssuedPrescription;
  const { rerender } = render(<PrescriptionSheet prescription={signed} timezone="Asia/Karachi" />);
  expect(screen.getByText("Registration no. 12345-P")).toBeTruthy();
  expect(screen.getByText("P-000001 · Female · 35 years")).toBeTruthy();
  expect(screen.getByText(ITEM.instructions).getAttribute("dir")).toBe("auto");
  expect(screen.getAllByRole("definition").map(({ textContent }) => textContent)).toEqual(["1 tablet", "Twice a day"]);
  expect(screen.queryByText(/Tolerated before|VOID/)).toBeNull();
  rerender(<PrescriptionSheet prescription={{ ...signed, status: "voided" }} timezone="Asia/Karachi" />);
  expect(screen.getByText("VOID. Do not dispense.")).toBeTruthy();
});
