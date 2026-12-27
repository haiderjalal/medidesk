import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { recordActivity } from "@/features/authentication/services/session.service";
import { safeRedirectPath } from "@/lib/security/safeRedirect";
import { createUserClient } from "@/lib/supabase/server";

const otpSchema = z.object({
  token_hash: z.string().min(1).max(500),
  type: z.enum(["signup", "recovery", "email", "email_change", "invite", "magiclink"]),
});

/** Handles links from confirmation and password reset emails, in either format Supabase sends. */
export async function GET(request: NextRequest): Promise<never> {
  const params = request.nextUrl.searchParams;
  const next = safeRedirectPath(params.get("next")) ?? "/start";
  const supabase = await createUserClient();

  const code = params.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) await recordActivity();
    redirect(error ? "/login?error=link" : next);
  }
  const otp = otpSchema.safeParse(Object.fromEntries(params));
  if (!otp.success) redirect("/login?error=link");
  const { error } = await supabase.auth.verifyOtp(otp.data);
  if (!error) await recordActivity();
  redirect(error ? "/login?error=link" : otp.data.type === "recovery" ? "/reset-password" : next);
}
