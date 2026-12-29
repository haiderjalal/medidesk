"use server";

import { revalidatePath } from "next/cache";

import { closeSupportRequest, createSupportRequest, decideSupportAccess, endSupportAccess, replySupportRequest } from "@/features/support/repositories/support.repository";
import { createRequestSchema, decideAccessSchema, grantReferenceSchema, replySchema, requestReferenceSchema } from "@/features/support/schemas/supportSchemas";
import { runAction } from "@/lib/actions";
import { requireClinicContact, requireClinicOwner } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

const refresh = () => revalidatePath("/app/settings/support", "layout");

export async function createRequestAction(input: unknown): Promise<ActionResult> {
  return runAction("create_support_request", createRequestSchema, input, async (data) => {
    await requireClinicContact(data.clinicId);
    await createSupportRequest(data);
    refresh();
    return undefined;
  });
}

export async function replyAction(input: unknown): Promise<ActionResult> {
  return runAction("reply_support_request", replySchema, input, async ({ clinicId, requestId, body }) => {
    await requireClinicContact(clinicId);
    await replySupportRequest(clinicId, requestId, body);
    refresh();
    return undefined;
  });
}

export async function closeRequestAction(input: unknown): Promise<ActionResult> {
  return runAction("close_support_request", requestReferenceSchema, input, async ({ clinicId, requestId }) => {
    await requireClinicContact(clinicId);
    await closeSupportRequest(clinicId, requestId);
    refresh();
    return undefined;
  });
}

export async function decideAccessAction(input: unknown): Promise<ActionResult> {
  return runAction("decide_support_access", decideAccessSchema, input, async ({ clinicId, grantId, approve }) => {
    await requireClinicOwner(clinicId);
    await decideSupportAccess(clinicId, grantId, approve);
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function endAccessAction(input: unknown): Promise<ActionResult> {
  return runAction("end_support_access", grantReferenceSchema, input, async ({ clinicId, grantId }) => {
    await requireClinicOwner(clinicId);
    await endSupportAccess(clinicId, grantId);
    revalidatePath("/app", "layout");
    return undefined;
  });
}
