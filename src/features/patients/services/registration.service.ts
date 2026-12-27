import "server-only";

import { findDuplicates, registerPatient, type DuplicateCandidate } from "@/features/patients/repositories/patient.repository";
import type { RegisterPatientInput } from "@/features/patients/schemas/patientSchemas";

export type RegistrationResult = { status: "registered"; patientId: string } | { status: "duplicates"; candidates: DuplicateCandidate[] };

/** Stops at possible duplicates until someone confirms this is a different person. */
export async function registerNewPatient(input: RegisterPatientInput): Promise<RegistrationResult> {
  if (!input.confirmDuplicate) {
    const candidates = await findDuplicates(input);
    if (candidates.length > 0) return { status: "duplicates", candidates };
  }
  return { status: "registered", patientId: await registerPatient(input) };
}
