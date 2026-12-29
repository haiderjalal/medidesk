"use server";

import { checkPassword } from "@/features/authentication/services/auth.service";
import { startExport } from "@/features/dataExport/repositories/export.repository";
import { startExportSchema } from "@/features/dataExport/schemas";
import { runAction } from "@/lib/actions";
import { getAuthenticatedUser, requireClinicOwner } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";
import { enforceUserLimit } from "@/lib/security/userLimits";
import type { ActionResult } from "@/types/action";

export async function startExportAction(input: unknown): Promise<ActionResult<{ exportId: string }>> {
  return runAction("start_export", startExportSchema, input, async ({ clinicId, password }) => {
    const clinic = await requireClinicOwner(clinicId);
    await enforceUserLimit("start_export", clinic.userId);
    const user = await getAuthenticatedUser();
    if (!user) throw new AppError("UNAUTHENTICATED");
    await checkPassword(user.email, password);
    return { exportId: await startExport(clinic.id, clinic.userId) };
  });
}
