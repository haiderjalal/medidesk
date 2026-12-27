import "server-only";

import { z } from "zod";

import type { ClinicProfileInput, CreateClinicInput } from "@/features/clinics/schemas/clinicSchemas";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const membershipSchema = z.object({
  clinic: z.object({ id: z.uuid(), name: z.string() }),
  role: z.object({ name: z.string() }),
});
export type Membership = z.infer<typeof membershipSchema>;

const profileSchema = z.object({
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  city: z.string().nullable(),
  province: z.string().nullable(),
});
export type ClinicProfile = z.infer<typeof profileSchema>;

const subscriptionSchema = z.object({ status: z.string(), expires_at: z.string() });
export type Subscription = z.infer<typeof subscriptionSchema>;

const auditSchema = z.object({
  id: z.uuid(),
  actor_id: z.uuid().nullable(),
  action: z.string(),
  created_at: z.string(),
  metadata: z.record(z.string(), z.unknown()),
});
export type AuditEntry = z.infer<typeof auditSchema>;

export async function listMemberships(userId: string): Promise<Membership[]> {
  const { data, error } = await (await createUserClient())
    .from("clinic_members")
    .select("clinic:clinics(id, name), role:roles(name)")
    .eq("user_id", userId)
    .eq("status", "active");
  if (error) throw fromDatabaseError(error);
  return z.array(membershipSchema).parse(data);
}

export async function createClinic(input: CreateClinicInput): Promise<string> {
  const { data, error } = await (await createUserClient()).rpc("create_clinic", {
    p_name: input.name,
    p_slug: input.slug,
    p_phone: input.phone,
    p_city: input.city,
    p_owner_is_doctor: input.ownerIsDoctor,
  });
  // The only rule the form cannot check first is the reserved-word list.
  if (error?.code === "23514") throw new AppError("SLUG_TAKEN");
  if (error) throw fromDatabaseError(error);
  return z.uuid().parse(data);
}

export async function getClinicProfile(clinicId: string): Promise<ClinicProfile> {
  const { data, error } = await (await createUserClient())
    .from("clinics").select("name, email, phone, address, city, province").eq("id", clinicId).single();
  if (error) throw fromDatabaseError(error);
  return profileSchema.parse(data);
}

export async function updateClinicProfile({ clinicId, ...input }: ClinicProfileInput): Promise<void> {
  const { data, error } = await (await createUserClient())
    .from("clinics")
    .update({
      name: input.name,
      email: input.email || null,
      phone: input.phone || null,
      address: input.address || null,
      city: input.city || null,
      province: input.province || null,
    })
    .eq("id", clinicId)
    .select("id");
  if (error) throw fromDatabaseError(error);
  // RLS filters rather than fails, so no updated row means no permission.
  if (data.length === 0) throw new AppError("FORBIDDEN");
}

export async function getSubscription(clinicId: string): Promise<Subscription | null> {
  const { data, error } = await (await createUserClient())
    .from("subscriptions").select("status, expires_at").eq("clinic_id", clinicId).neq("status", "cancelled").maybeSingle();
  if (error) throw fromDatabaseError(error);
  return data ? subscriptionSchema.parse(data) : null;
}

export async function listAuditEntries(clinicId: string, page: number, pageSize: number): Promise<{ entries: AuditEntry[]; total: number }> {
  const from = (page - 1) * pageSize;
  const { data, error, count } = await (await createUserClient())
    .from("audit_logs")
    .select("id, actor_id, action, created_at, metadata", { count: "exact" })
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + pageSize - 1);
  // PostgREST reports a page past the end as an error.
  if (error?.code === "PGRST103") return { entries: [], total: 0 };
  if (error) throw fromDatabaseError(error);
  return { entries: z.array(auditSchema).parse(data), total: count ?? 0 };
}
