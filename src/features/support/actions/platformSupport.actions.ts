"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { endMyAccess, replyAsSupport, requestSupportAccess } from "@/features/support/repositories/support.repository";
import { platformReplySchema, requestAccessSchema } from "@/features/support/schemas/supportSchemas";
import { runAction } from "@/lib/actions";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function platformReplyAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_reply_support", platformReplySchema, input, async ({ requestId, body, close }) => {
    await requirePlatformAdmin();
    await replyAsSupport(requestId, body, close);
    revalidatePath("/platform", "layout");
    return undefined;
  });
}

export async function requestAccessAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_request_access", requestAccessSchema, input, async ({ clinicId, reason, hours }) => {
    await requirePlatformAdmin();
    await requestSupportAccess(clinicId, reason, Number(hours));
    revalidatePath("/platform/clinics", "layout");
    return undefined;
  });
}

export async function endMyAccessAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_end_access", z.object({ grantId: z.uuid() }), input, async ({ grantId }) => {
    await requirePlatformAdmin();
    await endMyAccess(grantId);
    revalidatePath("/platform/clinics", "layout");
    return undefined;
  });
}
