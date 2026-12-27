"use server";

import { revalidatePath } from "next/cache";

import { activateClinic } from "@/features/clinics/services/activeClinic.service";
import {
  acceptInvitation, revokeInvitation, saveRole, setMemberPermission, updateMember,
} from "@/features/staff/repositories/staff.repository";
import {
  invitationTokenSchema, inviteSchema, memberPermissionSchema, revokeInvitationSchema, saveRoleSchema, updateMemberSchema,
} from "@/features/staff/schemas/staffSchemas";
import { createInvitationLink } from "@/features/staff/services/invitation.service";
import { runAction } from "@/lib/actions";
import { requirePermission, requireUser } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/security/rateLimit";
import type { ActionResult } from "@/types/action";

export async function inviteStaffAction(input: unknown): Promise<ActionResult<{ link: string }>> {
  return runAction("invite_staff", inviteSchema, input, async (data) => {
    await requirePermission(data.clinicId, "staff.manage");
    await enforceRateLimit({ action: "invite_staff", subject: data.clinicId, limit: 50, windowSeconds: 24 * 60 * 60 });
    const link = await createInvitationLink(data);
    revalidatePath("/app/staff");
    return { link };
  });
}

export async function revokeInvitationAction(input: unknown): Promise<ActionResult> {
  return runAction("revoke_invitation", revokeInvitationSchema, input, async ({ clinicId, invitationId }) => {
    await requirePermission(clinicId, "staff.manage");
    await revokeInvitation(clinicId, invitationId);
    revalidatePath("/app/staff");
    return undefined;
  });
}

export async function acceptInvitationAction(input: unknown): Promise<ActionResult> {
  return runAction("accept_invitation", invitationTokenSchema, input, async ({ token }) => {
    const user = await requireUser();
    await enforceRateLimit({ action: "accept_invitation", subject: user.id, limit: 20, windowSeconds: 60 * 60 });
    await activateClinic(user.id, await acceptInvitation(token));
    return undefined;
  });
}

export async function updateMemberAction(input: unknown): Promise<ActionResult> {
  return runAction("update_member", updateMemberSchema, input, async (data) => {
    await requirePermission(data.clinicId, "staff.manage");
    await updateMember(data);
    revalidatePath("/app/staff", "layout");
    return undefined;
  });
}

export async function setMemberPermissionAction(input: unknown): Promise<ActionResult> {
  return runAction("set_member_permission", memberPermissionSchema, input, async (data) => {
    await requirePermission(data.clinicId, "staff.manage");
    await setMemberPermission(data);
    revalidatePath("/app/staff", "layout");
    return undefined;
  });
}

export async function saveRoleAction(input: unknown): Promise<ActionResult> {
  return runAction("save_role", saveRoleSchema, input, async (data) => {
    await requirePermission(data.clinicId, "staff.manage");
    await saveRole(data);
    revalidatePath("/app/settings/roles");
    return undefined;
  });
}
