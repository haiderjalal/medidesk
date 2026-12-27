"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { removeFactorSchema, verifyCodeSchema } from "@/features/authentication/schemas/twoStepSchemas";
import {
  removeAuthenticator, startAuthenticatorSetup, verifyCode, type NewAuthenticator,
} from "@/features/authentication/services/twoStep.service";
import { runAction } from "@/lib/actions";
import { requirePasswordUser, requireUser } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/security/rateLimit";
import { safeRedirectPath } from "@/lib/security/safeRedirect";
import type { ActionResult } from "@/types/action";

export async function verifyCodeAction(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  return runAction("verify_code", verifyCodeSchema, input, async ({ factorId, code, next }) => {
    // Deliberately not requireUser(): this is how the second step gets completed.
    const user = await requirePasswordUser();
    await enforceRateLimit({ action: "verify_code", subject: user.id, limit: 10, windowSeconds: 15 * 60 });
    await verifyCode(factorId, code);
    revalidatePath("/", "layout");
    return { redirectTo: safeRedirectPath(next) ?? "/start" };
  });
}

export async function startSetupAction(): Promise<ActionResult<NewAuthenticator>> {
  return runAction("start_two_step_setup", z.undefined(), undefined, async () => {
    const user = await requireUser();
    await enforceRateLimit({ action: "start_two_step_setup", subject: user.id, limit: 10, windowSeconds: 60 * 60 });
    return startAuthenticatorSetup();
  });
}

export async function removeAuthenticatorAction(input: unknown): Promise<ActionResult> {
  return runAction("remove_authenticator", removeFactorSchema, input, async ({ factorId }) => {
    await requireUser();
    await removeAuthenticator(factorId);
    revalidatePath("/", "layout");
    return undefined;
  });
}
