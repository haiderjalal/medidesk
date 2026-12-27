import { z } from "zod";

import { parseMoney } from "@/lib/money";

export const serviceSchema = z.object({
  clinicId: z.uuid(),
  serviceId: z.uuid().nullable(),
  name: z.string().trim().min(2, "Please enter a name.").max(120),
  durationMinutes: z.string().refine((value) => /^[0-9]{1,3}$/.test(value) && Number(value) >= 5 && Number(value) <= 480, "Enter between 5 and 480 minutes."),
  /** Rupees as typed. Converted to paisa before saving. */
  fee: z.string().refine((value) => parseMoney(value) !== null, "Enter an amount, for example 1500."),
  active: z.boolean(),
  doctorIds: z.array(z.uuid()).max(200),
});
export type ServiceInput = z.output<typeof serviceSchema>;
