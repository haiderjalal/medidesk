import "server-only";

import { createClient, isAuthRetryableFetchError, type AuthError } from "@supabase/supabase-js";

import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { supabaseFetch } from "@/lib/supabase/fetch";
import { createUserClient } from "@/lib/supabase/server";

function toAppError(error: AuthError): AppError {
  if (isAuthRetryableFetchError(error)) return new AppError("UNAVAILABLE", { cause: error });
  switch (error.code) {
    case "invalid_credentials":
      return new AppError("INVALID_CREDENTIALS");
    case "email_not_confirmed":
      return new AppError("EMAIL_NOT_CONFIRMED");
    case "weak_password":
    case "same_password":
      return new AppError("WEAK_PASSWORD");
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return new AppError("RATE_LIMITED");
    default:
      return new AppError("UNEXPECTED", { cause: error });
  }
}

function confirmUrl(next: string): string {
  const url = new URL("/auth/confirm", getEnv().SITE_URL);
  url.searchParams.set("next", next);
  return url.toString();
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await (await createUserClient()).auth.signInWithPassword({ email, password });
  if (error) throw toAppError(error);
}

/** Asks for the password again. Uses a session of its own, so the person's real one and its second step are untouched. */
export async function checkPassword(email: string, password: string): Promise<void> {
  const env = getEnv();
  const { auth } = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    global: { fetch: supabaseFetch }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await auth.signInWithPassword({ email, password });
  if (error) throw error.code === "invalid_credentials" ? new AppError("WRONG_PASSWORD") : toAppError(error);
  await auth.signOut({ scope: "local" });
}

interface Registration {
  fullName: string;
  email: string;
  password: string;
  next: string;
}

/** Supabase answers the same way for a known address, so accounts cannot be discovered here. */
export async function signUp({ fullName, email, password, next }: Registration): Promise<void> {
  const { error } = await (await createUserClient()).auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName }, emailRedirectTo: confirmUrl(next) },
  });
  if (error && error.code !== "user_already_exists") throw toAppError(error);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await (await createUserClient()).auth.resetPasswordForEmail(email, {
    redirectTo: confirmUrl("/reset-password"),
  });
  if (error) throw toAppError(error);
}

/** Also ends every other session, in case the old password was known to someone else. */
export async function changePassword(password: string): Promise<void> {
  const supabase = await createUserClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toAppError(error);
  const { error: signOutError } = await supabase.auth.signOut({ scope: "others" });
  if (signOutError) throw toAppError(signOutError);
}

export async function signOut(): Promise<void> {
  await (await createUserClient()).auth.signOut({ scope: "local" });
}
