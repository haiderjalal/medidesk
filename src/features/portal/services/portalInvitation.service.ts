import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { insertPortalInvitation } from "@/features/portal/repositories/portalAccess.repository";
import { getEnv } from "@/lib/env";

/** Returns the link once. Only the token's hash is stored, so it cannot be shown again. */
export async function createPortalInvitationLink(input: { clinicId: string; patientId: string; relationship: string }): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await insertPortalInvitation({ ...input, tokenHash: createHash("sha256").update(token).digest("hex") });
  return new URL(`/patient-invite/${token}`, getEnv().SITE_URL).toString();
}
