import { z } from "zod";

import { MAX_QUESTIONS, questionSchema } from "@/features/intake/schemas/intakeSchemas";

export const templateKeySchema = z.string().regex(/^[a-z][a-z0-9_]{1,59}$/);

export const saveTemplateSchema = z.object({
  clinicId: z.uuid(),
  /** Null for a new template. */
  templateKey: templateKeySchema.nullable(),
  name: z.string().trim().min(2, "Give the template a name.").max(120, "Use at most 120 characters."),
  specialtyId: z.uuid("Please choose a specialty."),
  questions: z.array(questionSchema).min(1, "Add at least one question.").max(MAX_QUESTIONS),
});
export type SaveTemplateInput = z.output<typeof saveTemplateSchema>;

export const archiveTemplateSchema = z.object({ clinicId: z.uuid(), templateKey: templateKeySchema, archived: z.boolean() });
