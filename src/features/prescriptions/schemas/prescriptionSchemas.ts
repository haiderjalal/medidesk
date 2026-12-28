import { z } from "zod";

import { clinicalText } from "@/lib/clinicalText";

export const MAX_ITEMS = 30;
export const ITEM_LIMITS = { medicine: 120, strength: 60, dose: 80, frequency: 80, duration: 60, quantity: 40, instructions: 300 } as const;
export const ADVICE_LIMIT = 1_000;

/** What the database returns. Signed prescriptions stay readable if the input rules change. */
export const storedItemSchema = z.object({
  medicine: z.string(), strength: z.string(), dose: z.string(), frequency: z.string(), duration: z.string(), quantity: z.string(), instructions: z.string(),
});
export type PrescriptionItem = z.infer<typeof storedItemSchema>;

const named = (max: number, message: string) => clinicalText(max).transform((value) => value.trim()).refine((value) => value.length >= 2, message);

const itemSchema = z.object({
  medicine: named(ITEM_LIMITS.medicine, "Please name the medicine."),
  strength: clinicalText(ITEM_LIMITS.strength),
  dose: clinicalText(ITEM_LIMITS.dose),
  frequency: clinicalText(ITEM_LIMITS.frequency),
  duration: clinicalText(ITEM_LIMITS.duration),
  quantity: clinicalText(ITEM_LIMITS.quantity),
  instructions: clinicalText(ITEM_LIMITS.instructions),
});
const itemsSchema = z.array(itemSchema).max(MAX_ITEMS, `Use at most ${MAX_ITEMS} medicines.`);

const prescription = { clinicId: z.uuid(), prescriptionId: z.uuid() };

export const createPrescriptionSchema = z.object({ clinicId: z.uuid(), consultationId: z.uuid() });
export const prescriptionReferenceSchema = z.object(prescription);
export const savePrescriptionSchema = z.object({ ...prescription, revision: z.int().min(1), advice: clinicalText(ADVICE_LIMIT), items: itemsSchema });
export const signPrescriptionSchema = z.object({ ...prescription, revision: z.int().min(1), allergyReason: clinicalText(500) });
export const voidPrescriptionSchema = z.object({
  ...prescription,
  reason: clinicalText(500).refine((value) => value.trim().length >= 5, "Please give a reason of at least 5 characters."),
  replace: z.boolean(),
});
export const saveSetSchema = z.object({ clinicId: z.uuid(), name: named(80, "Please enter a name."), items: itemsSchema.min(1, "Add a medicine first.") });

/** Without transforms, because the form and the action share it. */
export const medicineSchema = z.object({
  clinicId: z.uuid(),
  name: z.string().trim().min(2, "Please enter the medicine's name.").max(ITEM_LIMITS.medicine),
  strength: z.string().trim().max(ITEM_LIMITS.strength),
});
export type MedicineInput = z.infer<typeof medicineSchema>;
export const listEntrySchema = z.object({ clinicId: z.uuid(), id: z.uuid(), active: z.boolean() });
