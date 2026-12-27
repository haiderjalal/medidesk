import "server-only";

import { z } from "zod";

import type { LocationInput } from "@/features/clinics/schemas/setupSchemas";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { cacheReferenceList } from "@/lib/sharedCache";
import { createUserClient } from "@/lib/supabase/server";

const locationRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  active: z.boolean(),
});
export type Location = z.infer<typeof locationRowSchema>;

const specialtySchema = z.object({ id: z.uuid(), name: z.string() });
export type Specialty = z.infer<typeof specialtySchema>;

export async function listLocations(clinicId: string): Promise<Location[]> {
  const { data, error } = await (await createUserClient())
    .from("clinic_locations").select("id, name, address, phone, active").eq("clinic_id", clinicId).order("created_at");
  if (error) throw fromDatabaseError(error);
  return z.array(locationRowSchema).parse(data);
}

export async function saveLocation({ clinicId, locationId, ...input }: LocationInput): Promise<void> {
  const table = (await createUserClient()).from("clinic_locations");
  const values = { name: input.name, address: input.address || null, phone: input.phone || null, active: input.active };
  const { data, error } = locationId
    ? await table.update(values).eq("clinic_id", clinicId).eq("id", locationId).select("id")
    : await table.insert({ clinic_id: clinicId, ...values }).select("id");
  if (error) throw fromDatabaseError(error);
  // RLS filters updates rather than failing them.
  if (data.length === 0) throw new AppError("FORBIDDEN");
}

export async function listSpecialties(): Promise<Specialty[]> {
  const supabase = await createUserClient();
  return cacheReferenceList("medical-specialties", async () => {
    const { data, error } = await supabase.from("medical_specialties").select("id, name").eq("active", true).order("name");
    if (error) throw fromDatabaseError(error);
    return z.array(specialtySchema).parse(data);
  });
}

export async function listClinicSpecialtyIds(clinicId: string): Promise<string[]> {
  const { data, error } = await (await createUserClient())
    .from("clinic_specialties").select("specialty_id").eq("clinic_id", clinicId).eq("active", true);
  if (error) throw fromDatabaseError(error);
  return z.array(z.object({ specialty_id: z.uuid() })).parse(data).map((row) => row.specialty_id);
}

export async function setClinicSpecialties(clinicId: string, specialtyIds: string[]): Promise<void> {
  const { error } = await (await createUserClient()).rpc("set_clinic_specialties", { p_clinic_id: clinicId, p_specialty_ids: specialtyIds });
  if (error) throw fromDatabaseError(error);
}
