import { z } from "zod";

export const startExportSchema = z.object({
  clinicId: z.uuid(),
  password: z.string().min(1, "Enter your password.").max(72, "This password is too long."),
});
