import "server-only";

import { z } from "zod";

import { storedItemSchema, type PrescriptionItem } from "@/features/prescriptions/schemas/prescriptionSchemas";
import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const warningSchema = z.object({ medicine: z.string(), substance: z.string(), severity: z.enum(["mild", "moderate", "severe", "unknown"]), reaction: z.string() });
export type AllergyWarning = z.infer<typeof warningSchema>;

/** What is printed besides the medicines. */
export const issuedSheetSchema = z.object({
  doctor: z.object({ name: z.string(), qualifications: z.string(), registration_number: z.string(), specialty: z.string() }),
  clinic: z.object({ name: z.string(), phone: z.string(), address: z.string() }),
  patient: z.object({ name: z.string(), number: z.string(), gender: z.enum(["male", "female", "other", "unknown"]), date_of_birth: z.string().nullable(), dob_is_estimated: z.boolean() }),
});
const issuedSchema = issuedSheetSchema.extend({ warnings: z.array(warningSchema), allergy_reason: z.string() });
const linkSchema = z.object({ id: z.uuid(), number: z.string().nullable() }).nullable();

const base = {
  id: z.uuid(),
  patient_id: z.uuid(),
  consultation_id: z.uuid(),
  doctor_id: z.uuid(),
  advice: z.string(),
  revision: z.number(),
  items: z.array(storedItemSchema),
  warnings: z.array(warningSchema),
  replaces: linkSchema,
  replaced_by: linkSchema,
};
const issued = { number: z.string(), issued: issuedSchema, signed_at: z.string() };
const prescriptionSchema = z.discriminatedUnion("status", [
  z.object({ ...base, status: z.literal("draft") }),
  z.object({ ...base, ...issued, status: z.literal("signed") }),
  z.object({ ...base, ...issued, status: z.literal("voided"), voided_at: z.string(), void_reason: z.string() }),
]);
export type Prescription = z.infer<typeof prescriptionSchema>;
export type IssuedPrescription = Exclude<Prescription, { status: "draft" }>;
export type PrintedPrescription = Pick<IssuedPrescription, "status" | "number" | "advice" | "items" | "signed_at"> & { issued: z.infer<typeof issuedSheetSchema> };

const savedSchema = z.object({ revision: z.number(), warnings: z.array(warningSchema) });
export type SavedPrescription = z.infer<typeof savedSchema>;

interface Reference {
  clinicId: string;
  prescriptionId: string;
}

async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await (await createUserClient()).rpc(name, args);
  if (error) throw fromDatabaseError(error);
  return data as unknown;
}

const toArgs = ({ clinicId, prescriptionId }: Reference) => ({ p_clinic_id: clinicId, p_prescription_id: prescriptionId });

/** The database records the view before it returns anything. */
export async function openPrescription(clinicId: string, prescriptionId: string): Promise<Prescription | null> {
  if (!z.uuid().safeParse(prescriptionId).success) return null;
  return prescriptionSchema.nullable().parse(await call("open_prescription", toArgs({ clinicId, prescriptionId })));
}

export async function createPrescription(clinicId: string, consultationId: string): Promise<string> {
  return z.uuid().parse(await call("create_prescription", { p_clinic_id: clinicId, p_consultation_id: consultationId }));
}

export async function savePrescription(input: Reference & { revision: number; advice: string; items: PrescriptionItem[] }): Promise<SavedPrescription> {
  return savedSchema.parse(await call("save_prescription_draft", { ...toArgs(input), p_revision: input.revision, p_advice: input.advice, p_items: input.items }));
}

export async function signPrescription(input: Reference & { revision: number; allergyReason: string }): Promise<void> {
  await call("sign_prescription", { ...toArgs(input), p_revision: input.revision, p_allergy_reason: input.allergyReason });
}

/** Returns the draft that replaces it, if one was asked for. */
export async function voidPrescription(input: Reference & { reason: string; replace: boolean }): Promise<string | null> {
  return z.uuid().nullable().parse(await call("void_prescription", { ...toArgs(input), p_reason: input.reason, p_replace: input.replace }));
}

export async function discardPrescription(input: Reference): Promise<void> {
  await call("discard_prescription", toArgs(input));
}
