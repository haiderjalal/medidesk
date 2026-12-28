"use server";

import { revalidatePath } from "next/cache";

import { addMedicine, savePrescriptionSet, setListEntryActive } from "@/features/prescriptions/repositories/medicine.repository";
import { createPrescription, discardPrescription, savePrescription, signPrescription, voidPrescription, type SavedPrescription } from "@/features/prescriptions/repositories/prescription.repository";
import {
  createPrescriptionSchema, listEntrySchema, medicineSchema, prescriptionReferenceSchema, savePrescriptionSchema, saveSetSchema, signPrescriptionSchema, voidPrescriptionSchema,
} from "@/features/prescriptions/schemas/prescriptionSchemas";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

const refreshClinic = () => revalidatePath("/app", "layout");

export async function createPrescriptionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction("create_prescription", createPrescriptionSchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.create");
    const id = await createPrescription(data.clinicId, data.consultationId);
    refreshClinic();
    return { id };
  });
}

/** Refreshes nothing: the form on screen already shows what is being saved. */
export async function savePrescriptionAction(input: unknown): Promise<ActionResult<SavedPrescription>> {
  return runAction("save_prescription", savePrescriptionSchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.create");
    return savePrescription(data);
  });
}

export async function signPrescriptionAction(input: unknown): Promise<ActionResult> {
  return runAction("sign_prescription", signPrescriptionSchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.sign");
    await signPrescription(data);
    refreshClinic();
    return undefined;
  });
}

export async function voidPrescriptionAction(input: unknown): Promise<ActionResult<{ replacementId: string | null }>> {
  return runAction("void_prescription", voidPrescriptionSchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.sign");
    const replacementId = await voidPrescription(data);
    refreshClinic();
    return { replacementId };
  });
}

export async function discardPrescriptionAction(input: unknown): Promise<ActionResult> {
  return runAction("discard_prescription", prescriptionReferenceSchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.create");
    await discardPrescription(data);
    refreshClinic();
    return undefined;
  });
}

export async function saveSetAction(input: unknown): Promise<ActionResult> {
  return runAction("save_prescription_set", saveSetSchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.create");
    await savePrescriptionSet(data.clinicId, data.name, data.items);
    refreshClinic();
    return undefined;
  });
}

export async function addMedicineAction(input: unknown): Promise<ActionResult> {
  return runAction("add_medicine", medicineSchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.create");
    await addMedicine(data);
    refreshClinic();
    return undefined;
  });
}

export async function setMedicineActiveAction(input: unknown): Promise<ActionResult> {
  return runAction("set_medicine_active", listEntrySchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.create");
    await setListEntryActive("medications", data.clinicId, data.id, data.active);
    refreshClinic();
    return undefined;
  });
}

export async function setPrescriptionSetActiveAction(input: unknown): Promise<ActionResult> {
  return runAction("set_prescription_set_active", listEntrySchema, input, async (data) => {
    await requirePermission(data.clinicId, "prescriptions.create");
    await setListEntryActive("prescription_templates", data.clinicId, data.id, data.active);
    refreshClinic();
    return undefined;
  });
}
