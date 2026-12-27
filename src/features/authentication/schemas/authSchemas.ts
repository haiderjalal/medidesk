import { z } from "zod";

const email = z.email("Please enter a valid email address.").max(254);
const newPassword = z
  .string()
  .min(10, "Use at least 10 characters.")
  // bcrypt ignores everything after 72 bytes.
  .refine((value) => new TextEncoder().encode(value).length <= 72, "This password is too long.");
const next = z.string().max(500);

export const loginSchema = z.object({ email, password: z.string().min(1, "Please enter your password."), next });
export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(120),
  email,
  password: newPassword,
  next,
});
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z
  .object({ password: newPassword, confirmation: z.string() })
  .refine((data) => data.password === data.confirmation, {
    path: ["confirmation"],
    message: "The passwords do not match.",
  });
