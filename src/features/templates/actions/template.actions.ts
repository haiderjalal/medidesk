"use server";

import { revalidatePath } from "next/cache";

import { saveTemplate, setTemplateArchived } from "@/features/templates/repositories/template.repository";
import { archiveTemplateSchema, saveTemplateSchema } from "@/features/templates/schemas/templateSchemas";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function saveTemplateAction(input: unknown): Promise<ActionResult> {
  return runAction("save_clinical_template", saveTemplateSchema, input, async (data) => {
    await requirePermission(data.clinicId, "templates.manage");
    await saveTemplate(data);
    revalidatePath("/app/clinical-templates", "layout");
    return undefined;
  });
}

export async function archiveTemplateAction(input: unknown): Promise<ActionResult> {
  return runAction("archive_clinical_template", archiveTemplateSchema, input, async ({ clinicId, templateKey, archived }) => {
    await requirePermission(clinicId, "templates.manage");
    await setTemplateArchived(clinicId, templateKey, archived);
    revalidatePath("/app/clinical-templates", "layout");
    return undefined;
  });
}
