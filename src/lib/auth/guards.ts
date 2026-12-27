import "server-only";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";

import { AppError, fromDatabaseError } from "@/lib/errors";
import { PERMISSION_KEYS, type PermissionKey } from "@/lib/permissions/keys";
import { createUserClient } from "@/lib/supabase/server";

export const ACTIVE_CLINIC_COOKIE = "medidesk_clinic";

export interface AuthenticatedUser {
  id: string;
  email: string;
  hasAuthenticator: boolean;
  /** True once a code from the authenticator was accepted in this session. */
  isSecondStepDone: boolean;
}

export interface ActiveClinic {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  roleKey: string;
  roleName: string;
  isDoctor: boolean;
  isWritable: boolean;
  permissions: ReadonlySet<PermissionKey>;
}

const accessSchema = z.object({
  role_key: z.string(),
  role_name: z.string(),
  is_doctor: z.boolean(),
  is_writable: z.boolean(),
  permission_keys: z.array(z.enum(PERMISSION_KEYS)),
});
const clinicSchema = z.object({ id: z.uuid(), name: z.string(), slug: z.string(), timezone: z.string() });

/** Verified with Supabase Auth on each request, not merely decoded from the cookie. */
export const getAuthenticatedUser = cache(async (): Promise<AuthenticatedUser | null> => {
  const { auth } = await createUserClient();
  const { data, error } = await auth.getUser();
  if (isAuthRetryableFetchError(error)) throw new AppError("UNAVAILABLE", { cause: error });
  if (!data.user?.email) return null;
  const { data: token } = await auth.getClaims();
  return {
    id: data.user.id,
    email: data.user.email,
    hasAuthenticator: data.user.factors?.some((factor) => factor.status === "verified") ?? false,
    isSecondStepDone: token?.claims.aal === "aal2",
  };
});

function owesSecondStep(user: AuthenticatedUser): boolean {
  return user.hasAuthenticator && !user.isSecondStepDone;
}

/** The clinic in the cookie, once the database confirms an active membership. */
export const getActiveClinic = cache(async (): Promise<ActiveClinic | null> => {
  const id = z.uuid().safeParse((await cookies()).get(ACTIVE_CLINIC_COOKIE)?.value);
  if (!id.success || !(await getAuthenticatedUser())) return null;
  const supabase = await createUserClient();
  const [access, clinic] = await Promise.all([
    supabase.rpc("get_my_access", { p_clinic_id: id.data }),
    supabase.from("clinics").select("id, name, slug, timezone").eq("id", id.data).maybeSingle(),
  ]);
  if (access.error) throw fromDatabaseError(access.error);
  if (clinic.error) throw fromDatabaseError(clinic.error);
  const [row] = z.array(accessSchema).parse(access.data);
  if (!row || !clinic.data) return null;
  return {
    ...clinicSchema.parse(clinic.data),
    roleKey: row.role_key,
    roleName: row.role_name,
    isDoctor: row.is_doctor,
    isWritable: row.is_writable,
    permissions: new Set(row.permission_keys),
  };
});

/** Whether the account is an administrator. Acting as one also needs the second step. */
export const isPlatformAdmin = cache(async (): Promise<boolean> => {
  const user = await getAuthenticatedUser();
  if (!user) return false;
  const { data, error } = await (await createUserClient())
    .from("platform_admins").select("user_id").eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (error) throw fromDatabaseError(error);
  return data !== null;
});

// --- For server actions: throw -------------------------------------------------

/** Password accepted, second step possibly still owed. Only for completing that step. */
export async function requirePasswordUser(): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser();
  if (!user) throw new AppError("UNAUTHENTICATED");
  return user;
}

export async function requireUser(): Promise<AuthenticatedUser> {
  const user = await requirePasswordUser();
  if (owesSecondStep(user)) throw new AppError("SECOND_STEP_REQUIRED");
  return user;
}

/** `clinicId` is the clinic the form was rendered for. It must still be the active one. */
export async function requireClinicMembership(clinicId: string): Promise<ActiveClinic> {
  await requireUser();
  const clinic = await getActiveClinic();
  if (!clinic) throw new AppError("FORBIDDEN");
  if (clinic.id !== clinicId) throw new AppError("CLINIC_CHANGED");
  return clinic;
}

export async function requirePermission(clinicId: string, key: PermissionKey): Promise<ActiveClinic> {
  const clinic = await requireClinicMembership(clinicId);
  if (!clinic.permissions.has(key)) throw new AppError(clinic.isWritable ? "FORBIDDEN" : "CLINIC_READ_ONLY");
  return clinic;
}

export async function requirePlatformAdmin(): Promise<AuthenticatedUser> {
  const user = await requireUser();
  if (!(await isPlatformAdmin())) throw new AppError("FORBIDDEN");
  if (!user.isSecondStepDone) throw new AppError("SECOND_STEP_REQUIRED");
  return user;
}

// --- For pages: redirect --------------------------------------------------------

/** `returnTo` is where to continue once the second step is done. */
export async function requirePageUser(returnTo = "/start"): Promise<AuthenticatedUser> {
  const user = (await getAuthenticatedUser()) ?? redirect("/login");
  if (owesSecondStep(user)) redirect(`/two-step?next=${encodeURIComponent(returnTo)}`);
  return user;
}

export async function requirePagePlatformAdmin(): Promise<AuthenticatedUser> {
  const user = await requirePageUser("/platform/clinics");
  if (!(await isPlatformAdmin())) notFound();
  if (!user.isSecondStepDone) redirect("/account/security?required=1");
  return user;
}

export async function requirePageClinic(): Promise<ActiveClinic> {
  await requirePageUser();
  return (await getActiveClinic()) ?? redirect("/select-clinic");
}
