import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { ServiceInput } from "@/features/services/schemas/serviceSchema";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { parseMoney } from "@/lib/money";
import { createUserClient } from "@/lib/supabase/server";

const serviceRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  duration_minutes: z.number(),
  fee_minor: z.number().int(),
  active: z.boolean(),
  doctor_services: z.array(z.object({ doctor_id: z.uuid(), active: z.boolean() })),
});

export interface Service {
  id: string;
  name: string;
  durationMinutes: number;
  feeMinor: number;
  active: boolean;
  doctorIds: string[];
}

export const listServices = cache(async (clinicId: string): Promise<Service[]> => {
  const { data, error } = await (await createUserClient())
    .from("services").select("id, name, duration_minutes, fee_minor, active, doctor_services(doctor_id, active)")
    .eq("clinic_id", clinicId).order("active", { ascending: false }).order("name");
  if (error) throw fromDatabaseError(error);
  return z.array(serviceRowSchema).parse(data).map((row) => ({
    id: row.id,
    name: row.name,
    durationMinutes: row.duration_minutes,
    feeMinor: row.fee_minor,
    active: row.active,
    doctorIds: row.doctor_services.filter(({ active }) => active).map(({ doctor_id }) => doctor_id),
  }));
});

export async function saveService(input: ServiceInput): Promise<void> {
  const feeMinor = parseMoney(input.fee);
  if (feeMinor === null) throw new AppError("VALIDATION");
  const { error } = await (await createUserClient()).rpc("save_service", {
    p_clinic_id: input.clinicId,
    p_service_id: input.serviceId,
    p_name: input.name,
    p_duration_minutes: Number(input.durationMinutes),
    p_fee_minor: feeMinor,
    p_active: input.active,
    p_doctor_ids: input.doctorIds,
  });
  if (error) throw fromDatabaseError(error);
}
