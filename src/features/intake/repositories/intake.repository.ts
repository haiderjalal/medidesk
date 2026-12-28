import "server-only";

import { z } from "zod";

import { answersSchema, questionSchema, type Answers, type SaveFormInput } from "@/features/intake/schemas/intakeSchemas";
import { fromDatabaseError } from "@/lib/errors";
import { callFunction } from "@/lib/supabase/rpc";
import { createUserClient } from "@/lib/supabase/server";

const isId = (value: string) => z.uuid().safeParse(value).success;
const text = z.string().nullable();

const formSchema = z.object({ id: z.uuid(), name: z.string(), active: z.boolean(), current_version: z.number() });
export type IntakeForm = z.infer<typeof formSchema>;

const responseSummarySchema = z.object({ id: z.uuid(), name: z.string(), status: z.enum(["sent", "submitted", "reviewed"]), created_at: z.string(), submitted_at: text });
export type IntakeResponseSummary = z.infer<typeof responseSummarySchema>;

const responseSchema = z.object({
  id: z.uuid(), patient_id: z.uuid(), name: z.string(), questions: z.array(questionSchema), answers: answersSchema, status: z.enum(["submitted", "reviewed"]),
  submitted_at: z.string(), submitted_by: z.string(), reviewed_at: text, reviewed_by: text,
});
export type IntakeResponse = z.infer<typeof responseSchema>;

const mySummarySchema = z.object({ id: z.uuid(), name: z.string(), is_open: z.boolean(), created_at: z.string(), submitted_at: text });
export type MyIntakeForm = z.infer<typeof mySummarySchema>;

const myResponseSchema = z.object({ id: z.uuid(), name: z.string(), questions: z.array(questionSchema), answers: answersSchema.nullable(), submitted_at: text });
export type MyIntakeResponse = z.infer<typeof myResponseSchema>;

export async function listIntakeForms(clinicId: string): Promise<IntakeForm[]> {
  const { data, error } = await (await createUserClient()).from("intake_forms").select("id, name, active, current_version").eq("clinic_id", clinicId).order("active", { ascending: false }).order("name").limit(500);
  if (error) throw fromDatabaseError(error);
  return z.array(formSchema).parse(data);
}

/** The newest version, which is the one that would be sent. */
export async function getIntakeForm(clinicId: string, id: string): Promise<Pick<IntakeResponse, "id" | "name" | "questions"> | null> {
  if (!isId(id)) return null;
  const { data, error } = await (await createUserClient())
    .from("intake_form_versions").select("name, questions").eq("clinic_id", clinicId).eq("form_id", id).order("version", { ascending: false }).limit(1).maybeSingle();
  if (error) throw fromDatabaseError(error);
  const version = responseSchema.pick({ name: true, questions: true }).nullable().parse(data);
  return version && { id, ...version };
}

export async function saveIntakeForm({ clinicId, formId, name, questions }: SaveFormInput): Promise<string> {
  return z.uuid().parse(await callFunction("save_intake_form", { p_clinic_id: clinicId, p_form_id: formId, p_name: name, p_questions: questions }));
}

export async function setIntakeFormActive(clinicId: string, formId: string, active: boolean): Promise<void> {
  await callFunction("set_intake_form_active", { p_clinic_id: clinicId, p_form_id: formId, p_active: active });
}

export async function sendIntakeForm(clinicId: string, patientId: string, formId: string): Promise<void> {
  await callFunction("send_intake_form", { p_clinic_id: clinicId, p_patient_id: patientId, p_form_id: formId });
}

export async function withdrawIntakeForm(clinicId: string, responseId: string): Promise<void> {
  await callFunction("withdraw_intake_form", { p_clinic_id: clinicId, p_response_id: responseId });
}

export async function listIntakeResponses(clinicId: string, patientId: string): Promise<IntakeResponseSummary[]> {
  return z.array(responseSummarySchema).parse(await callFunction("list_intake_responses", { p_clinic_id: clinicId, p_patient_id: patientId }));
}

/** The database records who opened the answers. */
export async function openIntakeResponse(clinicId: string, id: string): Promise<IntakeResponse | null> {
  return isId(id) ? responseSchema.nullable().parse(await callFunction("open_intake_response", { p_clinic_id: clinicId, p_response_id: id })) : null;
}

export async function reviewIntakeResponse(clinicId: string, responseId: string): Promise<void> {
  await callFunction("review_intake_response", { p_clinic_id: clinicId, p_response_id: responseId });
}

export async function listMyIntakeForms(accountId: string): Promise<MyIntakeForm[]> {
  return z.array(mySummarySchema).parse(await callFunction("list_my_intake_forms", { p_account_id: accountId }));
}

export async function openMyIntakeForm(accountId: string, id: string): Promise<MyIntakeResponse | null> {
  return isId(id) ? myResponseSchema.nullable().parse(await callFunction("open_my_intake_form", { p_account_id: accountId, p_response_id: id })) : null;
}

export async function submitMyIntakeForm(accountId: string, responseId: string, answers: Answers): Promise<void> {
  await callFunction("submit_my_intake_form", { p_account_id: accountId, p_response_id: responseId, p_answers: answers });
}
