import "server-only";

import { z } from "zod";

const envSchema = z.object({
  SITE_URL: z.url(),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Read lazily so that a build does not need secrets. */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variables: ${names}. See .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

/** Emails are optional. Without both values nothing is sent, and the settings page says so. */
export function getEmailSettings(): { apiKey: string; from: string } | null {
  const { RESEND_API_KEY: apiKey, EMAIL_FROM: from } = process.env;
  return apiKey && z.email().safeParse(from).success ? { apiKey, from: from ?? "" } : null;
}

export function getCronSecret(): string | null {
  const secret = process.env.CRON_SECRET;
  return secret && secret.length >= 16 ? secret : null;
}
