import "server-only";

import type { AuthError } from "@supabase/supabase-js";

import { AppError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

export interface Authenticator {
  id: string;
  createdAt: string;
}

export interface NewAuthenticator {
  factorId: string;
  /** An SVG image as a data URI. */
  qrCode: string;
  secret: string;
}

function toAppError(error: AuthError): AppError {
  switch (error.code) {
    case "mfa_verification_failed":
    case "mfa_challenge_expired":
    case "mfa_factor_not_found":
      return new AppError("INVALID_CODE");
    case "insufficient_aal":
      return new AppError("SECOND_STEP_REQUIRED");
    case "too_many_enrolled_mfa_factors":
      return new AppError("TOO_MANY_AUTHENTICATORS");
    case "over_request_rate_limit":
      return new AppError("RATE_LIMITED");
    default:
      return new AppError("UNEXPECTED", { cause: error });
  }
}

export async function listAuthenticators(): Promise<Authenticator[]> {
  const { data, error } = await (await createUserClient()).auth.mfa.listFactors();
  if (error) throw toAppError(error);
  return data.totp.map((factor) => ({ id: factor.id, createdAt: factor.created_at }));
}

export async function startAuthenticatorSetup(): Promise<NewAuthenticator> {
  const { mfa } = (await createUserClient()).auth;
  const existing = await mfa.listFactors();
  if (existing.error) throw toAppError(existing.error);
  // Abandoned setups would otherwise count towards the limit.
  for (const factor of existing.data.all) {
    if (factor.factor_type !== "totp" || factor.status !== "unverified") continue;
    const { error } = await mfa.unenroll({ factorId: factor.id });
    if (error) throw toAppError(error);
  }
  const { data, error } = await mfa.enroll({
    factorType: "totp",
    issuer: "MediDesk",
    // Names must be unique per user.
    friendlyName: `Authenticator ${crypto.randomUUID()}`,
  });
  if (error) throw toAppError(error);
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

/** Finishes setup the first time and completes sign-in after that. */
export async function verifyCode(factorId: string, code: string): Promise<void> {
  const { error } = await (await createUserClient()).auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, "") });
  if (error) throw toAppError(error);
}

export async function removeAuthenticator(factorId: string): Promise<void> {
  const { auth } = await createUserClient();
  const { error } = await auth.mfa.unenroll({ factorId });
  if (error) throw toAppError(error);
  // The session's level is stored in its token, so issue a new one.
  const refreshed = await auth.refreshSession();
  if (refreshed.error) throw toAppError(refreshed.error);
}
