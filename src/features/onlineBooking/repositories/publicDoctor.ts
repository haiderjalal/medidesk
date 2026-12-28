import { z } from "zod";

export const publicDoctorSchema = z.object({
  id: z.uuid(), name: z.string(), qualifications: z.string(), specialty: z.string(),
  services: z.array(z.object({ id: z.uuid(), name: z.string(), minutes: z.number() })),
});
export type PublicDoctor = z.infer<typeof publicDoctorSchema>;
