import "server-only";

import { z } from "zod";

import { storedItemSchema, type MedicineInput, type PrescriptionItem } from "@/features/prescriptions/schemas/prescriptionSchemas";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { readPage, toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { createUserClient } from "@/lib/supabase/server";

const medicineSchema = z.object({ id: z.uuid(), name: z.string(), strength: z.string(), active: z.boolean() });
export type Medicine = z.infer<typeof medicineSchema>;

const setSchema = z.object({ id: z.uuid(), name: z.string(), items: z.array(storedItemSchema) });
export type PrescriptionSet = z.infer<typeof setSchema>;

/** As many as one answer may hold. Medicines past this can still be typed by hand. */
const MAX_SUGGESTIONS = 1_000;
const UNIQUE_VIOLATION = "23505";

type DatabaseFailure = Parameters<typeof fromDatabaseError>[0];
const toListError = (error: DatabaseFailure) => (error.code === UNIQUE_VIOLATION ? new AppError("NAME_TAKEN", { cause: error }) : fromDatabaseError(error));

export async function listMedicines(clinicId: string, request: PageRequest): Promise<PageOf<Medicine>> {
  return readPage(
    await (await createUserClient()).from("medications").select("id, name, strength, active", { count: "exact" })
      .eq("clinic_id", clinicId).order("active", { ascending: false }).order("name").order("strength").order("id").range(...toRange(request)),
    (rows) => z.array(medicineSchema).parse(rows),
  );
}

export async function listMedicineSuggestions(clinicId: string): Promise<Medicine[]> {
  const { data, error } = await (await createUserClient()).from("medications").select("id, name, strength, active")
    .eq("clinic_id", clinicId).eq("active", true).order("name").order("strength").limit(MAX_SUGGESTIONS);
  if (error) throw fromDatabaseError(error);
  return z.array(medicineSchema).parse(data);
}

export async function listPrescriptionSets(clinicId: string): Promise<PrescriptionSet[]> {
  const { data, error } = await (await createUserClient()).from("prescription_templates").select("id, name, items")
    .eq("clinic_id", clinicId).eq("active", true).order("name").limit(MAX_SUGGESTIONS);
  if (error) throw fromDatabaseError(error);
  return z.array(setSchema).parse(data);
}

export async function addMedicine({ clinicId, name, strength }: MedicineInput): Promise<void> {
  const { error } = await (await createUserClient()).from("medications").insert({ clinic_id: clinicId, name, strength });
  if (error) throw toListError(error);
}

export async function setListEntryActive(table: "medications" | "prescription_templates", clinicId: string, id: string, active: boolean): Promise<void> {
  const { data, error } = await (await createUserClient()).from(table).update({ active }).eq("clinic_id", clinicId).eq("id", id).select("id");
  if (error) throw toListError(error);
  if (data.length === 0) throw new AppError("FORBIDDEN");
}

export async function savePrescriptionSet(clinicId: string, name: string, items: PrescriptionItem[]): Promise<void> {
  const { error } = await (await createUserClient()).rpc("save_prescription_set", { p_clinic_id: clinicId, p_name: name, p_items: items });
  if (error) throw fromDatabaseError(error);
}
