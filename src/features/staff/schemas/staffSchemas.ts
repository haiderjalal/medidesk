import { z } from "zod";

import { PERMISSION_KEYS } from "@/lib/permissions/keys";

export const MEMBER_STATUSES = ["active", "suspended", "removed"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const invitationTokenSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

export const inviteSchema = z.object({
  clinicId: z.uuid(),
  email: z.email("Please enter a valid email address.").max(254),
  roleId: z.uuid("Please choose a role."),
});

export const revokeInvitationSchema = z.object({ clinicId: z.uuid(), invitationId: z.uuid() });

export const updateMemberSchema = z.object({
  clinicId: z.uuid(),
  memberId: z.uuid(),
  roleId: z.uuid(),
  status: z.enum(MEMBER_STATUSES),
});

export const memberPermissionSchema = z.object({
  clinicId: z.uuid(),
  memberId: z.uuid(),
  key: z.enum(PERMISSION_KEYS),
  effect: z.enum(["grant", "deny"]).nullable(),
});

export const saveRoleSchema = z.object({
  clinicId: z.uuid(),
  roleId: z.uuid().nullable(),
  name: z.string().trim().min(2, "Please enter a role name.").max(60),
  permissionKeys: z.array(z.enum(PERMISSION_KEYS)).min(1, "Choose at least one permission."),
});

export type SaveRoleInput = z.output<typeof saveRoleSchema>;
