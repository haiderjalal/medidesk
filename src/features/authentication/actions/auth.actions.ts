"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema,
} from "@/features/authentication/schemas/authSchemas";
import {
  changePassword, requestPasswordReset, signIn, signOut, signUp,
} from "@/features/authentication/services/auth.service";
import { recordActivity, signOutOtherSessions } from "@/features/authentication/services/session.service";
import { runAction } from "@/lib/actions";
import { ACTIVITY_COOKIE } from "@/lib/auth/activity";
import { ACTIVE_CLINIC_COOKIE, requireUser } from "@/lib/auth/guards";
import { enforceRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { safeRedirectPath } from "@/lib/security/safeRedirect";
import type { ActionResult } from "@/types/action";

const FIFTEEN_MINUTES = 15 * 60;
const ONE_HOUR = 60 * 60;

async function limitByEmailAndIp(action: string, email: string, windowSeconds: number, perEmail: number): Promise<void> {
  await Promise.all([
    enforceRateLimit({ action: `${action}:email`, subject: email.toLowerCase(), limit: perEmail, windowSeconds }),
    // Higher, because a whole clinic can share one connection.
    enforceRateLimit({ action: `${action}:ip`, subject: await getClientIp(), limit: perEmail * 10, windowSeconds }),
  ]);
}

export async function loginAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  return runAction("login", loginSchema, input, async ({ email, password, next }) => {
    await limitByEmailAndIp("login", email, FIFTEEN_MINUTES, 10);
    await signIn(email, password);
    await recordActivity();
    return { redirectTo: safeRedirectPath(next) ?? "/start" };
  });
}

export async function registerAction(input: unknown): Promise<ActionResult> {
  return runAction("register", registerSchema, input, async (data) => {
    await limitByEmailAndIp("register", data.email, ONE_HOUR, 5);
    await signUp({ ...data, next: safeRedirectPath(data.next) ?? "/start" });
    return undefined;
  });
}

export async function forgotPasswordAction(input: unknown): Promise<ActionResult> {
  return runAction("forgot_password", forgotPasswordSchema, input, async ({ email }) => {
    await limitByEmailAndIp("forgot_password", email, ONE_HOUR, 5);
    await requestPasswordReset(email);
    return undefined;
  });
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  return runAction("reset_password", resetPasswordSchema, input, async ({ password }) => {
    const user = await requireUser();
    await enforceRateLimit({ action: "reset_password", subject: user.id, limit: 5, windowSeconds: ONE_HOUR });
    await changePassword(password);
    return undefined;
  });
}

export async function signOutOthersAction(): Promise<ActionResult> {
  return runAction("sign_out_others", z.undefined(), undefined, async () => {
    await requireUser();
    await signOutOtherSessions();
    return undefined;
  });
}

/** Ends the session without redirecting, for callers that reload the page themselves. */
export async function endSessionAction(): Promise<void> {
  await signOut();
  const store = await cookies();
  store.delete(ACTIVE_CLINIC_COOKIE);
  store.delete(ACTIVITY_COOKIE);
}

export async function logoutAction(): Promise<void> {
  await endSessionAction();
  redirect("/login");
}
