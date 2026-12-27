import "server-only";

import { z } from "zod";

import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const clinicSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  city: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  status: z.enum(["active", "suspended"]),
  created_at: z.string(),
  subscriptions: z.array(z.object({ status: z.string(), expires_at: z.string() })),
});
export type PlatformClinic = z.infer<typeof clinicSchema>;

const COLUMNS = "id, name, slug, city, email, phone, status, created_at, subscriptions(status, expires_at)";

export async function listClinics(page: number, pageSize: number): Promise<{ clinics: PlatformClinic[]; total: number }> {
  const from = (page - 1) * pageSize;
  const { data, error, count } = await (await createUserClient())
    .from("clinics")
    .select(COLUMNS, { count: "exact" })
    .neq("subscriptions.status", "cancelled")
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + pageSize - 1);
  // PostgREST reports a page past the end as an error.
  if (error?.code === "PGRST103") return { clinics: [], total: 0 };
  if (error) throw fromDatabaseError(error);
  return { clinics: z.array(clinicSchema).parse(data), total: count ?? 0 };
}

export async function getClinic(id: string): Promise<PlatformClinic | null> {
  const { data, error } = await (await createUserClient())
    .from("clinics").select(COLUMNS).eq("id", id).neq("subscriptions.status", "cancelled").maybeSingle();
  if (error) throw fromDatabaseError(error);
  return data ? clinicSchema.parse(data) : null;
}

export async function setClinicStatus(clinicId: string, status: "active" | "suspended", reason: string): Promise<void> {
  const { error } = await (await createUserClient()).rpc("platform_set_clinic_status", { p_clinic_id: clinicId, p_status: status, p_reason: reason });
  if (error) throw fromDatabaseError(error);
}

export async function extendSubscription(clinicId: string, expiresAt: string, reason: string): Promise<void> {
  const { error } = await (await createUserClient()).rpc("platform_extend_subscription", { p_clinic_id: clinicId, p_expires_at: expiresAt, p_reason: reason });
  if (error) throw fromDatabaseError(error);
}
