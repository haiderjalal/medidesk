import "server-only";

import { z } from "zod";

import type { Period } from "@/features/reports/period";
import { toRange, type PageRequest } from "@/lib/paging";
import { callFunction } from "@/lib/supabase/rpc";

const count = z.number();

const activitySchema = z.object({
  booked: count, walk_ins: count, completed: count, cancelled: count, no_show: count, new_patients: count,
  by_doctor: z.array(z.object({ key: z.string(), booked: count, walk_ins: count, completed: count, cancelled: count, no_show: count })),
  by_service: z.array(z.object({ key: z.string(), booked: count, completed: count })),
  /** 1 is Monday. */
  by_weekday: z.array(z.object({ weekday: count, visits: count })),
  charged: z.array(z.object({ key: z.string(), quantity: count, total_minor: count })),
});
export type ActivityReport = z.infer<typeof activitySchema>;

const clinicalSchema = z.object({
  signed_visits: count, patients: count, prescriptions: count,
  by_doctor: z.array(z.object({ key: z.string(), visits: count, patients: count })),
  diagnoses: z.array(z.object({ key: z.string(), visits: count })),
  procedures: z.array(z.object({ key: z.string(), visits: count })),
});
export type ClinicalReport = z.infer<typeof clinicalSchema>;

const unpaidSchema = z.object({
  patient_id: z.uuid(), patient_name: z.string(), patient_number: z.string(), phone: z.string().nullable(),
  owed_minor: count, oldest_unpaid: z.string().nullable(), total: count, total_owed_minor: count,
});
export type UnpaidPatient = z.infer<typeof unpaidSchema>;

const forPeriod = (clinicId: string, { from, to }: Period) => ({ p_clinic_id: clinicId, p_from: from, p_to: to });

export async function getActivityReport(clinicId: string, period: Period): Promise<ActivityReport> {
  return activitySchema.parse(await callFunction("activity_report", forPeriod(clinicId, period)));
}

/** Counts only, with no patient named. */
export async function getClinicalReport(clinicId: string, period: Period): Promise<ClinicalReport> {
  return clinicalSchema.parse(await callFunction("clinical_report", forPeriod(clinicId, period)));
}

export async function listUnpaidPatients(clinicId: string, request: PageRequest): Promise<{ patients: UnpaidPatient[]; total: number; owedMinor: number }> {
  const patients = z.array(unpaidSchema).parse(await callFunction("unpaid_report", { p_clinic_id: clinicId, p_limit: request.pageSize, p_offset: toRange(request)[0] }));
  return { patients, total: patients[0]?.total ?? 0, owedMinor: patients[0]?.total_owed_minor ?? 0 };
}
