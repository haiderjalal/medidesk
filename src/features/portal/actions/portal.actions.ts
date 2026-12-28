"use server";

import { revalidatePath } from "next/cache";

import { acceptPortalInvitation } from "@/features/portal/repositories/portal.repository";
import { removePortalAccount, revokePortalInvitation, setRecordShared } from "@/features/portal/repositories/portalAccess.repository";
import { acceptPortalSchema, invitePatientSchema, portalAccountSchema, portalInvitationSchema, shareRecordSchema } from "@/features/portal/schemas/portalSchemas";
import { createPortalInvitationLink } from "@/features/portal/services/portalInvitation.service";
import { runAction } from "@/lib/actions";
import { requireClinicMembership, requirePermission, requireUser } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";
import type { PermissionKey } from "@/lib/permissions/keys";
import { enforceUserLimit } from "@/lib/security/userLimits";
import type { ActionResult } from "@/types/action";

const SHARE_PERMISSION: Record<"consultation" | "prescription" | "document", PermissionKey> = {
  consultation: "consultations.read", prescription: "prescriptions.read", document: "documents.read",
};

export async function invitePatientAction(input: unknown): Promise<ActionResult<{ link: string }>> {
  return runAction("invite_patient", invitePatientSchema, input, async (data) => {
    const { userId } = await requirePermission(data.clinicId, "patients.update");
    await enforceUserLimit("invite_patient", userId);
    const link = await createPortalInvitationLink(data);
    revalidatePath(`/app/patients/${data.patientId}`);
    return { link };
  });
}

/** The database checks who may do this, because it must also work while the clinic is read-only. */
export async function revokePortalInvitationAction(input: unknown): Promise<ActionResult> {
  return runAction("revoke_portal_invitation", portalInvitationSchema, input, async ({ clinicId, invitationId }) => {
    await requireClinicMembership(clinicId);
    await revokePortalInvitation(clinicId, invitationId);
    revalidatePath("/app/patients", "layout");
    return undefined;
  });
}

export async function removePortalAccountAction(input: unknown): Promise<ActionResult> {
  return runAction("remove_portal_account", portalAccountSchema, input, async ({ clinicId, accountId }) => {
    await requireClinicMembership(clinicId);
    await removePortalAccount(clinicId, accountId);
    revalidatePath("/app/patients", "layout");
    return undefined;
  });
}

export async function shareRecordAction(input: unknown): Promise<ActionResult> {
  return runAction("share_record", shareRecordSchema, input, async (data) => {
    await requirePermission(data.clinicId, SHARE_PERMISSION[data.kind]);
    await setRecordShared(data);
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function acceptPortalInvitationAction(input: unknown): Promise<ActionResult<{ accountId: string }>> {
  return runAction("accept_portal_invitation", acceptPortalSchema, input, async (data) => {
    const user = await requireUser();
    await enforceUserLimit("accept_portal_invitation", user.id);
    const accountId = await acceptPortalInvitation(data);
    if (!accountId) throw new AppError("PORTAL_DETAILS_WRONG");
    return { accountId };
  });
}
