import { z } from "zod";

export const verifyCodeSchema = z.object({
  factorId: z.uuid(),
  // Authenticator apps often show the code with a space in the middle.
  code: z.string().regex(/^\s*\d{3}\s?\d{3}\s*$/, "Enter the 6-digit code from your app."),
  next: z.string().max(500),
});

export const removeFactorSchema = z.object({ factorId: z.uuid() });
