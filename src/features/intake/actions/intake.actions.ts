"use server";

import { revalidatePath } from "next/cache";

import { reviewIntakeResponse, saveIntakeForm, sendIntakeForm, setIntakeFormActive, submitMyIntakeForm, withdrawIntakeForm } from "@/features/intake/repositories/intake.repository";
import { formActiveSchema, saveFormSchema, sendFormSchema, staffResponseSchema, submitFormSchema } from "@/features/intake/schemas/intakeSchemas";
import { runAction } from "@/lib/actions";
import { requirePermission, requireUser } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function saveIntakeFormAction(input: unknown): Promise<ActionResult<{ formId: string }>> {
  return runAction("save_intake_form", saveFormSchema, input, async (data) => {
    await requirePermission(data.clinicId, "templates.manage");
    const formId = await saveIntakeForm(data);
    revalidatePath("/app/intake-forms", "layout");
    return { formId };
  });
}

export async function setIntakeFormActiveAction(input: unknown): Promise<ActionResult> {
  return runAction("set_intake_form_active", formActiveSchema, input, async ({ clinicId, formId, active }) => {
    await requirePermission(clinicId, "templates.manage");
    await setIntakeFormActive(clinicId, formId, active);
    revalidatePath("/app/intake-forms", "layout");
    return undefined;
  });
}

export async function sendIntakeFormAction(input: unknown): Promise<ActionResult> {
  return runAction("send_intake_form", sendFormSchema, input, async ({ clinicId, patientId, formId }) => {
    await requirePermission(clinicId, "patients.update");
    await sendIntakeForm(clinicId, patientId, formId);
    revalidatePath(`/app/patients/${patientId}/forms`);
    return undefined;
  });
}

export async function withdrawIntakeFormAction(input: unknown): Promise<ActionResult> {
  return runAction("withdraw_intake_form", staffResponseSchema, input, async ({ clinicId, responseId }) => {
    await requirePermission(clinicId, "patients.update");
    await withdrawIntakeForm(clinicId, responseId);
    revalidatePath("/app/patients", "layout");
    return undefined;
  });
}

export async function reviewIntakeResponseAction(input: unknown): Promise<ActionResult> {
  return runAction("review_intake_response", staffResponseSchema, input, async ({ clinicId, responseId }) => {
    await requirePermission(clinicId, "consultations.create");
    await reviewIntakeResponse(clinicId, responseId);
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function submitMyIntakeFormAction(input: unknown): Promise<ActionResult> {
  return runAction("submit_my_intake_form", submitFormSchema, input, async ({ accountId, responseId, answers }) => {
    await requireUser();
    await submitMyIntakeForm(accountId, responseId, answers);
    revalidatePath(`/portal/${accountId}`, "layout");
    return undefined;
  });
}
