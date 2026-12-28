import "server-only";

import { z } from "zod";

import type { AllergyInput, HistoryEntryInput, MedicalKind, MedicalStatusInput, MedicationInput } from "@/features/patients/schemas/patientSchemas";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const TABLES = { history: "patient_medical_history", allergy: "allergies", medication: "patient_medications" } as const satisfies Record<MedicalKind, string>;
const recorded = { id: z.uuid(), recorded_by: z.uuid(), created_at: z.string() };
const status = z.enum(["active", "resolved", "entered_in_error"]);

const historySchema = z.object({
  ...recorded, status, category: z.enum(["condition", "surgery", "family", "social", "immunisation", "other"]), description: z.string(), onset: z.string().nullable(),
});
const allergySchema = z.object({
  ...recorded, status, substance: z.string(), reaction: z.string().nullable(), severity: z.enum(["mild", "moderate", "severe", "unknown"]),
});
const medicationSchema = z.object({
  ...recorded, status: z.enum(["active", "stopped", "entered_in_error"]), name: z.string(), dosage: z.string().nullable(), started_on: z.string().nullable(), stopped_on: z.string().nullable(),
});

export interface MedicalBackground {
  history: z.infer<typeof historySchema>[];
  allergies: z.infer<typeof allergySchema>[];
  medications: z.infer<typeof medicationSchema>[];
}

/** Records the view at the same time. If that fails, nothing is returned. */
export async function openMedicalBackground(clinicId: string, patientId: string): Promise<MedicalBackground> {
  const supabase = await createUserClient();
  const logView = async () => {
    const { error } = await supabase.rpc("log_medical_history_view", { p_clinic_id: clinicId, p_patient_id: patientId });
    if (error) throw fromDatabaseError(error);
  };
  const read = async (table: string, columns: string) => {
    const { data, error } = await supabase
      .from(table).select(`id, status, recorded_by, created_at, ${columns}`)
      .eq("clinic_id", clinicId).eq("patient_id", patientId).order("created_at", { ascending: false });
    if (error) throw fromDatabaseError(error);
    return data as unknown;
  };
  const [history, allergies, medications] = await Promise.all([
    read(TABLES.history, "category, description, onset"),
    read(TABLES.allergy, "substance, reaction, severity"),
    read(TABLES.medication, "name, dosage, started_on, stopped_on"),
    logView(),
  ]);
  return {
    history: z.array(historySchema).parse(history),
    allergies: z.array(allergySchema).parse(allergies),
    medications: z.array(medicationSchema).parse(medications),
  };
}

async function insertEntry(kind: MedicalKind, values: Record<string, string | null>): Promise<void> {
  const { error } = await (await createUserClient()).from(TABLES[kind]).insert(values);
  if (error) throw fromDatabaseError(error);
}

export function addHistoryEntry({ clinicId, patientId, category, description, onset }: HistoryEntryInput): Promise<void> {
  return insertEntry("history", { clinic_id: clinicId, patient_id: patientId, category, description, onset: onset || null });
}

export function addAllergy({ clinicId, patientId, substance, reaction, severity }: AllergyInput): Promise<void> {
  return insertEntry("allergy", { clinic_id: clinicId, patient_id: patientId, substance, reaction: reaction || null, severity });
}

export function addMedication({ clinicId, patientId, name, dosage, startedOn }: MedicationInput): Promise<void> {
  return insertEntry("medication", { clinic_id: clinicId, patient_id: patientId, name, dosage: dosage || null, started_on: startedOn || null });
}

export async function setMedicalStatus({ clinicId, patientId, kind, entryId, change }: MedicalStatusInput, today: string): Promise<void> {
  const values =
    change === "entered_in_error" ? { status: change }
    : kind === "medication" ? { status: "stopped", stopped_on: today }
    : { status: "resolved" };
  const { data, error } = await (await createUserClient())
    .from(TABLES[kind]).update(values).eq("clinic_id", clinicId).eq("patient_id", patientId).eq("id", entryId).eq("status", "active").select("id");
  if (error) throw fromDatabaseError(error);
  if (data.length === 0) throw new AppError("FORBIDDEN");
}
