import "server-only";

import { cookies } from "next/headers";

import { listMemberships } from "@/features/clinics/repositories/clinic.repository";
import { listMyPortals } from "@/features/portal/repositories/portal.repository";
import { ACTIVE_CLINIC_COOKIE, isPlatformAdmin } from "@/lib/auth/guards";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

const THIRTY_DAYS = 30 * 24 * 60 * 60;

async function rememberClinic(clinicId: string): Promise<void> {
  (await cookies()).set(ACTIVE_CLINIC_COOKIE, clinicId, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().SITE_URL.startsWith("https://"),
    path: "/",
    maxAge: THIRTY_DAYS,
  });
}

export async function activateClinic(userId: string, clinicId: string): Promise<void> {
  const memberships = await listMemberships(userId);
  if (!memberships.some(({ clinic }) => clinic.id === clinicId)) throw new AppError("FORBIDDEN");
  await rememberClinic(clinicId);
}

/** Decides where someone lands after signing in. */
export async function resolveStartPath(userId: string): Promise<string> {
  const [memberships, isAdmin, portals] = await Promise.all([listMemberships(userId), isPlatformAdmin(), listMyPortals()]);
  const [first] = memberships;
  if (!first && portals.length > 0 && !isAdmin) return "/portal";
  if (!first) return isAdmin ? "/platform/clinics" : "/onboarding";
  if (memberships.length > 1 || isAdmin || portals.length > 0) return "/select-clinic";
  await rememberClinic(first.clinic.id);
  return "/app/dashboard";
}
