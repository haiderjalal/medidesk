import "server-only";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";

import { AppError, fromDatabaseError } from "@/lib/errors";
import { PERMISSION_KEYS, type PermissionKey } from "@/lib/permissions/keys";
import { startEarly } from "@/lib/startEarly";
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
  /** The signed-in member. */
  userId: string;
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

async function fetchClinicAccess(clinicId: string) {
  const supabase = await createUserClient();
  return Promise.all([
    supabase.rpc("get_my_access", { p_clinic_id: clinicId }),
    supabase.from("clinics").select("id, name, slug, timezone").eq("id", clinicId).maybeSingle(),
  ]);
}

/**
 * The database checks the token and the session itself, so it is asked while Supabase Auth
 * confirms the user. Its answer is ignored unless the user is confirmed.
 */
async function readActiveClinic(confirmedUser: Promise<AuthenticatedUser | null>): Promise<ActiveClinic | null> {
  const id = z.uuid().safeParse((await cookies()).get(ACTIVE_CLINIC_COOKIE)?.value);
  if (!id.success) return null;
  const answers = startEarly(fetchClinicAccess(id.data));
  const user = await confirmedUser;
  if (!user) return null;
  const [access, clinic] = await answers;
  if (access.error) throw fromDatabaseError(access.error);
  if (clinic.error) throw fromDatabaseError(clinic.error);
  const [row] = z.array(accessSchema).parse(access.data);
  if (!row || !clinic.data) return null;
  return {
    ...clinicSchema.parse(clinic.data),
    userId: user.id,
    roleKey: row.role_key,
    roleName: row.role_name,
    isDoctor: row.is_doctor,
    isWritable: row.is_writable,
    permissions: new Set(row.permission_keys),
  };
}

/** The clinic in the cookie, once the database confirms an active membership. */
export const getActiveClinic = cache((): Promise<ActiveClinic | null> => readActiveClinic(getAuthenticatedUser()));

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

function assertFullySignedIn(user: AuthenticatedUser | null): asserts user is AuthenticatedUser {
  if (!user) throw new AppError("UNAUTHENTICATED");
  if (owesSecondStep(user)) throw new AppError("SECOND_STEP_REQUIRED");
}

export async function requireUser(): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser();
  assertFullySignedIn(user);
  return user;
}

/** `clinicId` is the clinic the form was rendered for. It must still be the active one. */
export async function requireClinicMembership(clinicId: string): Promise<ActiveClinic> {
  // React's cache does not work in actions, so the same answer is passed on instead of asking twice.
  const user = startEarly(getAuthenticatedUser());
  const access = startEarly(readActiveClinic(user));
  assertFullySignedIn(await user);
  const clinic = await access;
  if (!clinic) throw new AppError("FORBIDDEN");
  if (clinic.id !== clinicId) throw new AppError("CLINIC_CHANGED");
  return clinic;
}

export async function requirePermission(clinicId: string, key: PermissionKey): Promise<ActiveClinic> {
  const clinic = await requireClinicMembership(clinicId);
  if (!clinic.permissions.has(key)) throw new AppError(clinic.isWritable ? "FORBIDDEN" : "CLINIC_READ_ONLY");
  return clinic;
}

/** For the subscription and for support, which must keep working once the clinic is read-only. */
export function isClinicContact({ permissions }: ActiveClinic): boolean {
  return permissions.has("clinic.settings.manage") || permissions.has("staff.manage");
}

export async function requireClinicContact(clinicId: string): Promise<ActiveClinic> {
  const clinic = await requireClinicMembership(clinicId);
  if (!isClinicContact(clinic)) throw new AppError("FORBIDDEN");
  return clinic;
}

export async function requireClinicOwner(clinicId: string): Promise<ActiveClinic> {
  const clinic = await requireClinicMembership(clinicId);
  if (clinic.roleKey !== "clinic_owner") throw new AppError("FORBIDDEN");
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
  const clinic = startEarly(getActiveClinic());
  await requirePageUser();
  return (await clinic) ?? redirect("/select-clinic");
}
