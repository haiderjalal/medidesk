import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { insertInvitation } from "@/features/staff/repositories/staff.repository";
import { getEnv } from "@/lib/env";

interface NewInvitation {
  clinicId: string;
  email: string;
  roleId: string;
}

/** Returns the link once. Only the token's hash is stored, so it cannot be shown again. */
export async function createInvitationLink(input: NewInvitation): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await insertInvitation({ ...input, tokenHash: createHash("sha256").update(token).digest("hex") });
  return new URL(`/invite/${token}`, getEnv().SITE_URL).toString();
}
