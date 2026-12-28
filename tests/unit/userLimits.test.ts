import { beforeEach, expect, it, vi } from "vitest";

import { bookAppointmentAction } from "@/features/appointments/actions/appointment.actions";
import { createBooking } from "@/features/appointments/services/booking.service";
import { revealIdentifierAction, searchPatientsAction } from "@/features/patients/actions/patient.actions";
import { uploadDocumentAction } from "@/features/patients/actions/record.actions";
import { revealIdentifier, searchPatients } from "@/features/patients/repositories/patient.repository";
import { uploadDocument } from "@/features/patients/services/document.service";
import { requirePermission, type ActiveClinic } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security/rateLimit";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), unstable_cache: vi.fn() }));
vi.mock("@/lib/security/rateLimit", () => ({ enforceRateLimit: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requirePermission: vi.fn() }));
vi.mock("@/features/patients/repositories/patient.repository", () => ({ searchPatients: vi.fn(), revealIdentifier: vi.fn() }));
vi.mock("@/features/patients/services/document.service", () => ({ uploadDocument: vi.fn() }));
vi.mock("@/features/appointments/services/booking.service", () => ({ createBooking: vi.fn() }));

const ID = "11111111-1111-4111-8111-111111111111";
const uploadForm = () => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ clinicId: ID, patientId: ID, title: "Report", category: "other" })) form.set(key, value);
  form.set("file", new File(["%PDF-1.7"], "a.pdf", { type: "application/pdf" }));
  return form;
};

const ACTIONS = [
  ["search_patients", () => searchPatientsAction({ clinicId: ID, query: "khan", status: "active", page: 1 }), searchPatients],
  ["reveal_identifier", () => revealIdentifierAction({ clinicId: ID, patientId: ID, itemId: ID }), revealIdentifier],
  ["upload_document", () => uploadDocumentAction(uploadForm()), uploadDocument],
  ["book_appointment", () => bookAppointmentAction({ clinicId: ID, patientId: ID, doctorId: ID, serviceId: ID, startsAt: "2027-01-04T04:00:00.000Z", note: "", requestKey: ID, repeat: null }), createBooking],
] as const;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requirePermission).mockResolvedValue({ userId: "user-1" } as ActiveClinic);
});

it.each(ACTIONS)("%s runs within the limit and stops above it", async (action, run, work) => {
  expect(await run()).toMatchObject({ success: true });
  expect(enforceRateLimit).toHaveBeenCalledWith(expect.objectContaining({ action, subject: "user-1" }));
  expect(work).toHaveBeenCalledOnce();

  vi.mocked(enforceRateLimit).mockRejectedValue(new AppError("RATE_LIMITED"));
  expect(await run()).toMatchObject({ success: false, code: "RATE_LIMITED" });
  expect(work).toHaveBeenCalledOnce();
});

it.each(ACTIONS)("%s checks permission before counting", async (_action, run) => {
  vi.mocked(requirePermission).mockRejectedValue(new AppError("FORBIDDEN"));
  expect(await run()).toMatchObject({ code: "FORBIDDEN" });
  expect(enforceRateLimit).not.toHaveBeenCalled();
});
