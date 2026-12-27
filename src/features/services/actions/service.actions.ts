"use server";

import { revalidatePath } from "next/cache";

import { saveService } from "@/features/services/repositories/service.repository";
import { serviceSchema } from "@/features/services/schemas/serviceSchema";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function saveServiceAction(input: unknown): Promise<ActionResult> {
  return runAction("save_service", serviceSchema, input, async (data) => {
    await requirePermission(data.clinicId, "services.manage");
    await saveService(data);
    revalidatePath("/app/services");
    return undefined;
  });
}
