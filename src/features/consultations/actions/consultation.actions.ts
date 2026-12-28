"use server";

import { revalidatePath } from "next/cache";

import { amendNote, cancelConsultation, chooseTemplate, saveNote, signNote, startConsultation } from "@/features/consultations/repositories/consultation.repository";
import { amendNoteSchema, cancelConsultationSchema, chooseTemplateSchema, saveNoteSchema, signNoteSchema, startConsultationSchema } from "@/features/consultations/schemas/consultationSchemas";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

/** Starting and signing also move the appointment and the waiting room. */
const refreshClinic = () => revalidatePath("/app", "layout");

export async function startConsultationAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction("start_consultation", startConsultationSchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.create");
    const id = await startConsultation(data);
    refreshClinic();
    return { id };
  });
}

/** Refreshes nothing: the form on screen already shows what is being saved. */
export async function saveNoteAction(input: unknown): Promise<ActionResult<{ revision: number }>> {
  return runAction("save_note", saveNoteSchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.create");
    return { revision: await saveNote(data) };
  });
}

export async function chooseTemplateAction(input: unknown): Promise<ActionResult> {
  return runAction("choose_template", chooseTemplateSchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.create");
    await chooseTemplate(data);
    revalidatePath(`/app/consultations/${data.consultationId}`);
    return undefined;
  });
}

export async function signNoteAction(input: unknown): Promise<ActionResult> {
  return runAction("sign_note", signNoteSchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.sign");
    await signNote(data.clinicId, data.consultationId, data.revision);
    refreshClinic();
    return undefined;
  });
}

export async function amendNoteAction(input: unknown): Promise<ActionResult> {
  return runAction("amend_note", amendNoteSchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.sign");
    await amendNote(data);
    refreshClinic();
    return undefined;
  });
}

export async function cancelConsultationAction(input: unknown): Promise<ActionResult> {
  return runAction("cancel_consultation", cancelConsultationSchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.create");
    await cancelConsultation(data.clinicId, data.consultationId, data.reason);
    refreshClinic();
    return undefined;
  });
}
