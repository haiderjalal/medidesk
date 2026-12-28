import "server-only";

import { z } from "zod";

import { questionSchema } from "@/features/intake/schemas/intakeSchemas";
import type { SaveTemplateInput } from "@/features/templates/schemas/templateSchemas";
import { callFunction } from "@/lib/supabase/rpc";

const templateSchema = z.object({
  id: z.uuid(),
  template_key: z.string(),
  version: z.number(),
  name: z.string(),
  specialty_id: z.uuid().nullable(),
  specialty: z.string().nullable(),
  questions: z.array(questionSchema),
  /** Starters come from MediDesk and must be saved as the clinic's own before use. */
  source: z.enum(["general", "starter", "clinic"]),
  archived: z.boolean(),
});
export type Template = z.infer<typeof templateSchema>;

/** The newest version of each. */
export async function listTemplates(clinicId: string): Promise<Template[]> {
  return z.array(templateSchema).parse(await callFunction("list_clinical_templates", { p_clinic_id: clinicId }));
}

export async function saveTemplate({ clinicId, templateKey, name, specialtyId, questions }: SaveTemplateInput): Promise<void> {
  await callFunction("save_clinical_template", { p_clinic_id: clinicId, p_key: templateKey, p_name: name, p_specialty_id: specialtyId, p_questions: questions });
}

export async function setTemplateArchived(clinicId: string, templateKey: string, archived: boolean): Promise<void> {
  await callFunction("set_clinical_template_archived", { p_clinic_id: clinicId, p_key: templateKey, p_archived: archived });
}
