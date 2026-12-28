import "server-only";

import { z } from "zod";

import { RELATIONSHIPS, type RecordKind } from "@/features/portal/schemas/portalSchemas";
import { callFunction } from "@/lib/supabase/rpc";

const relationship = z.enum(RELATIONSHIPS);
const accessSchema = z.object({
  accounts: z.array(z.object({ id: z.uuid(), name: z.string(), email: z.string().nullable(), relationship, verified_at: z.string() })),
  invitation: z.object({ id: z.uuid(), relationship, expires_at: z.string() }).nullable(),
});
export type PortalAccess = z.infer<typeof accessSchema>;

export async function getPortalAccess(clinicId: string, patientId: string): Promise<PortalAccess> {
  return accessSchema.parse(await callFunction("get_portal_access", { p_clinic_id: clinicId, p_patient_id: patientId }));
}

export async function insertPortalInvitation(input: { clinicId: string; patientId: string; relationship: string; tokenHash: string }): Promise<void> {
  await callFunction("create_portal_invitation", {
    p_clinic_id: input.clinicId, p_patient_id: input.patientId, p_relationship: input.relationship, p_token_hash: input.tokenHash,
  });
}

export async function revokePortalInvitation(clinicId: string, invitationId: string): Promise<void> {
  await callFunction("revoke_portal_invitation", { p_clinic_id: clinicId, p_invitation_id: invitationId });
}

export async function removePortalAccount(clinicId: string, accountId: string): Promise<void> {
  await callFunction("remove_portal_account", { p_clinic_id: clinicId, p_account_id: accountId });
}

export async function setRecordShared(input: { clinicId: string; kind: RecordKind; recordId: string; shared: boolean }): Promise<void> {
  await callFunction("set_portal_share", { p_clinic_id: input.clinicId, p_kind: input.kind, p_record_id: input.recordId, p_shared: input.shared });
}

/** The IDs of a patient's records of one kind that the patient can see now. */
export async function listSharedRecords(clinicId: string, patientId: string, kind: RecordKind): Promise<ReadonlySet<string>> {
  return new Set(z.array(z.uuid()).parse(await callFunction("list_shared_records", { p_clinic_id: clinicId, p_patient_id: patientId, p_kind: kind })));
}
