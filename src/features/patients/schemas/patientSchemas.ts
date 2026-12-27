import { z } from "zod";

import { CONSENT_LABELS, CONSENT_METHODS, DOCUMENT_LABELS, GENDER_LABELS, HISTORY_LABELS, IDENTIFIER_LABELS, SEVERITY_LABELS } from "@/features/patients/labels";
import { normalizePhone } from "@/lib/phone";

const keysOf = <K extends string>(labels: Record<K, string>) => Object.keys(labels) as [K, ...K[]];
const PHONE_MESSAGE = "Please enter a valid phone number, for example 0300 1234567.";
const optionalText = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);
const requiredText = (message: string, max: number) => z.string().trim().min(2, message).max(max, `Use at most ${max} characters.`);

/** Typed any way people write it; sent and stored in international form. */
const requiredPhone = z.string().refine((value) => normalizePhone(value) !== null, PHONE_MESSAGE).transform((value) => normalizePhone(value) ?? "");
const optionalPhone = z
  .string()
  .refine((value) => value.trim() === "" || normalizePhone(value) !== null, PHONE_MESSAGE)
  .transform((value) => normalizePhone(value) ?? "");

/** One day of slack, because the clinic's date can be ahead of UTC. */
const isPastDate = (value: string) => value >= "1900-01-01" && value <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const optionalDate = z.union([
  z.literal(""),
  z.iso.date("Please enter a valid date.").refine(isPastDate, "Please enter a date that is not in the future."),
]);

const patientDetails = {
  clinicId: z.uuid(),
  fullName: requiredText("Please enter the patient's name.", 120),
  gender: z.enum(keysOf(GENDER_LABELS), "Please choose one."),
  dateOfBirth: optionalDate,
  dobIsEstimated: z.boolean(),
  phone: optionalPhone,
  email: z.union([z.literal(""), z.email("Please enter a valid email address.").max(254)]),
  address: optionalText(300),
  city: optionalText(80),
};

export const registerPatientSchema = z.object({
  ...patientDetails,
  cnic: z
    .string()
    .refine((value) => value.trim() === "" || /^[0-9]{13}$/.test(value.replace(/[\s-]/g, "")), "A CNIC has 13 digits.")
    .transform((value) => value.replace(/[\s-]/g, "")),
  confirmDuplicate: z.boolean(),
});
export type RegisterPatientInput = z.output<typeof registerPatientSchema>;

export const updatePatientSchema = z.object({ ...patientDetails, patientId: z.uuid() });
export type UpdatePatientInput = z.output<typeof updatePatientSchema>;

export const patientStatusSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid(), status: z.enum(["active", "archived", "deceased"]) });

export const searchPatientsSchema = z.object({
  clinicId: z.uuid(),
  query: z.string().max(120),
  status: z.enum(["active", "archived", "deceased", "all"]),
  page: z.int().min(1).max(10_000),
});
export type SearchPatientsInput = z.output<typeof searchPatientsSchema>;

export const contactSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  name: requiredText("Please enter a name.", 120),
  relationship: requiredText("For example mother, husband or friend.", 60),
  phone: requiredPhone,
  isEmergency: z.boolean(),
  isGuardian: z.boolean(),
});
export type ContactInput = z.output<typeof contactSchema>;

export const identifierSchema = z
  .object({
    clinicId: z.uuid(),
    patientId: z.uuid(),
    type: z.enum(keysOf(IDENTIFIER_LABELS)),
    value: z.string().transform((value) => value.replace(/[\s-]/g, "").toUpperCase()),
  })
  .refine(({ type, value }) => (type === "cnic" || type === "b_form" ? /^[0-9]{13}$/ : /^[A-Z0-9]{4,30}$/).test(value), {
    path: ["value"],
    message: "Please check this number. A CNIC or B-Form has 13 digits.",
  });
export type IdentifierInput = z.output<typeof identifierSchema>;

/** A contact or ID number of one patient. */
export const patientItemSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid(), itemId: z.uuid() });

export const consentSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  type: z.enum(keysOf(CONSENT_LABELS)),
  version: z.string().trim().min(1, "Please enter which wording was used.").max(40, "Use at most 40 characters."),
  given: z.enum(["yes", "no"]),
  method: z.enum(keysOf(CONSENT_METHODS)),
});
export type ConsentInput = z.output<typeof consentSchema>;

export const historyEntrySchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  category: z.enum(keysOf(HISTORY_LABELS)),
  description: requiredText("Please describe it.", 500),
  onset: optionalText(60),
});
export type HistoryEntryInput = z.output<typeof historyEntrySchema>;

export const allergySchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  substance: requiredText("Please enter what they react to.", 120),
  reaction: optionalText(300),
  severity: z.enum(keysOf(SEVERITY_LABELS)),
});
export type AllergyInput = z.output<typeof allergySchema>;

export const medicationSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  name: requiredText("Please enter the medicine.", 120),
  dosage: optionalText(200),
  startedOn: optionalDate,
});
export type MedicationInput = z.output<typeof medicationSchema>;

export const MEDICAL_KINDS = ["history", "allergy", "medication"] as const;
export type MedicalKind = (typeof MEDICAL_KINDS)[number];

export const medicalStatusSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  kind: z.enum(MEDICAL_KINDS),
  entryId: z.uuid(),
  /** "ended" means resolved, or stopped for a medicine. */
  change: z.enum(["ended", "entered_in_error"]),
});
export type MedicalStatusInput = z.output<typeof medicalStatusSchema>;

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;

export const documentSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  title: requiredText("Please enter a title.", 120),
  category: z.enum(keysOf(DOCUMENT_LABELS)),
  file: z
    .custom<File>((value) => value instanceof File && value.size > 0, "Please choose a file.")
    .refine((file) => file.size <= MAX_DOCUMENT_BYTES, "This file is larger than 4 MB. Please choose a smaller one."),
});
export type DocumentInput = z.output<typeof documentSchema>;
