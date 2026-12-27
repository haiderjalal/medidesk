import "server-only";

import { cache } from "react";
import { z } from "zod";

import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const personSchema = z.object({ user_id: z.uuid(), full_name: z.string(), is_active_doctor: z.boolean(), specialty: z.string().nullable() });
export type ClinicPerson = z.infer<typeof personSchema>;

/** Names only, so every member may see them. Includes people who have left. */
export const listClinicPeople = cache(async (clinicId: string): Promise<ClinicPerson[]> => {
  const { data, error } = await (await createUserClient()).rpc("list_clinic_people", { p_clinic_id: clinicId });
  if (error) throw fromDatabaseError(error);
  return z.array(personSchema).parse(data);
});

export async function getPeopleNames(clinicId: string): Promise<Map<string, string>> {
  return new Map((await listClinicPeople(clinicId)).map((person) => [person.user_id, person.full_name]));
}
