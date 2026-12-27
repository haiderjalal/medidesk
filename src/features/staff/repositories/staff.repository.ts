import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";

import { MEMBER_STATUSES, type MemberStatus, type SaveRoleInput } from "@/features/staff/schemas/staffSchemas";
import { fromDatabaseError } from "@/lib/errors";
import { PERMISSION_KEYS, type PermissionKey } from "@/lib/permissions/keys";
import { cacheReferenceList } from "@/lib/sharedCache";
import { createUserClient } from "@/lib/supabase/server";

const roleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  is_system_role: z.boolean(),
  role_permissions: z.array(z.object({ permissions: z.object({ key: z.enum(PERMISSION_KEYS) }) })),
});
const memberSchema = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  role_id: z.uuid(),
  status: z.enum(MEMBER_STATUSES),
  profiles: z.object({ full_name: z.string(), email: z.string().nullable() }),
});
const invitationSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  expires_at: z.string(),
  roles: z.object({ name: z.string() }),
});
const permissionSchema = z.object({ key: z.enum(PERMISSION_KEYS), description: z.string() });
const overrideSchema = z.object({
  effect: z.enum(["grant", "deny"]),
  permissions: z.object({ key: z.enum(PERMISSION_KEYS) }),
});

export interface Role {
  id: string;
  name: string;
  isSystem: boolean;
  permissionKeys: PermissionKey[];
}
export type Member = z.infer<typeof memberSchema>;
export type Invitation = z.infer<typeof invitationSchema>;
export type Permission = z.infer<typeof permissionSchema>;
export interface PermissionOverride {
  key: PermissionKey;
  effect: "grant" | "deny";
}

function throwOnError(error: PostgrestError | null): void {
  if (error) throw fromDatabaseError(error);
}

export async function listRoles(clinicId: string): Promise<Role[]> {
  const { data, error } = await (await createUserClient())
    .from("roles")
    .select("id, name, is_system_role, role_permissions(permissions(key))")
    .or(`clinic_id.is.null,clinic_id.eq.${z.uuid().parse(clinicId)}`)
    .order("is_system_role", { ascending: false })
    .order("name");
  throwOnError(error);
  return z.array(roleSchema).parse(data).map((role) => ({
    id: role.id,
    name: role.name,
    isSystem: role.is_system_role,
    permissionKeys: role.role_permissions.map(({ permissions }) => permissions.key),
  }));
}

const MEMBER_COLUMNS = "id, user_id, role_id, status, profiles(full_name, email)";

export async function listMembers(clinicId: string): Promise<Member[]> {
  const { data, error } = await (await createUserClient())
    .from("clinic_members").select(MEMBER_COLUMNS).eq("clinic_id", clinicId).neq("status", "removed").order("joined_at");
  throwOnError(error);
  return z.array(memberSchema).parse(data);
}

export async function getMember(clinicId: string, memberId: string): Promise<Member | null> {
  const { data, error } = await (await createUserClient())
    .from("clinic_members").select(MEMBER_COLUMNS).eq("clinic_id", clinicId).eq("id", memberId).maybeSingle();
  throwOnError(error);
  return data ? memberSchema.parse(data) : null;
}

export async function listPermissions(): Promise<Permission[]> {
  const supabase = await createUserClient();
  return cacheReferenceList("permissions", async () => {
    const { data, error } = await supabase.from("permissions").select("key, description").order("key");
    throwOnError(error);
    return z.array(permissionSchema).parse(data);
  });
}

export async function listOverrides(clinicId: string, memberId: string): Promise<PermissionOverride[]> {
  const { data, error } = await (await createUserClient())
    .from("member_permissions").select("effect, permissions(key)").eq("clinic_id", clinicId).eq("member_id", memberId);
  throwOnError(error);
  return z.array(overrideSchema).parse(data).map((row) => ({ key: row.permissions.key, effect: row.effect }));
}

export async function listOpenInvitations(clinicId: string): Promise<Invitation[]> {
  const { data, error } = await (await createUserClient())
    .from("clinic_invitations")
    .select("id, email, expires_at, roles(name)")
    .eq("clinic_id", clinicId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  throwOnError(error);
  return z.array(invitationSchema).parse(data);
}

export async function insertInvitation(input: { clinicId: string; email: string; roleId: string; tokenHash: string }): Promise<void> {
  const { error } = await (await createUserClient()).rpc("create_invitation", {
    p_clinic_id: input.clinicId, p_email: input.email, p_role_id: input.roleId, p_token_hash: input.tokenHash,
  });
  throwOnError(error);
}

export async function revokeInvitation(clinicId: string, invitationId: string): Promise<void> {
  const { error } = await (await createUserClient()).rpc("revoke_invitation", { p_clinic_id: clinicId, p_invitation_id: invitationId });
  throwOnError(error);
}

export async function findInvitation(token: string): Promise<{ clinicName: string; roleName: string } | null> {
  const { data, error } = await (await createUserClient()).rpc("get_invitation", { p_token: token });
  throwOnError(error);
  const [row] = z.array(z.object({ clinic_name: z.string(), role_name: z.string() })).parse(data);
  return row ? { clinicName: row.clinic_name, roleName: row.role_name } : null;
}

export async function acceptInvitation(token: string): Promise<string> {
  const { data, error } = await (await createUserClient()).rpc("accept_invitation", { p_token: token });
  throwOnError(error);
  return z.uuid().parse(data);
}

export async function updateMember(input: { clinicId: string; memberId: string; roleId: string; status: MemberStatus }): Promise<void> {
  const { error } = await (await createUserClient()).rpc("update_member", {
    p_clinic_id: input.clinicId, p_member_id: input.memberId, p_role_id: input.roleId, p_status: input.status,
  });
  throwOnError(error);
}

export async function setMemberPermission(input: { clinicId: string; memberId: string; key: PermissionKey; effect: "grant" | "deny" | null }): Promise<void> {
  const { error } = await (await createUserClient()).rpc("set_member_permission", {
    p_clinic_id: input.clinicId, p_member_id: input.memberId, p_key: input.key, p_effect: input.effect,
  });
  throwOnError(error);
}

export async function saveRole(input: SaveRoleInput): Promise<void> {
  const { error } = await (await createUserClient()).rpc("save_clinic_role", {
    p_clinic_id: input.clinicId, p_role_id: input.roleId, p_name: input.name, p_permission_keys: input.permissionKeys,
  });
  throwOnError(error);
}
