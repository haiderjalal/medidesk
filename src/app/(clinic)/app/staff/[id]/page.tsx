import { KeyRound, SlidersHorizontal, Stethoscope, UserRound } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { listSpecialties } from "@/features/clinics/repositories/setup.repository";
import { DoctorProfileForm } from "@/features/staff/components/DoctorProfileForm";
import { MemberAccessForm } from "@/features/staff/components/MemberAccessForm";
import { PermissionOverrides } from "@/features/staff/components/PermissionOverrides";
import { getDoctorProfile } from "@/features/staff/repositories/doctorProfile.repository";
import { getMember, listOverrides, listPermissions, listRoles } from "@/features/staff/repositories/staff.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Staff member" };

export default async function StaffMemberPage({ params }: { params: Promise<{ id: string }> }): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  if (!clinic.permissions.has("staff.manage")) return <NoAccess />;
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [member, roles, permissions, overrides] = await Promise.all([
    getMember(clinic.id, id.data), listRoles(clinic.id), listPermissions(), listOverrides(clinic.id, id.data),
  ]);
  if (!member || member.status === "removed") notFound();
  const [doctor, specialties] = await Promise.all([getDoctorProfile(clinic.id, member.user_id), listSpecialties()]);
  const rolePermissions = new Set(roles.find((role) => role.id === member.role_id)?.permissionKeys);
  const effects = new Map(overrides.map(({ key, effect }) => [key, effect]));
  return (
    <>
      <PageHeader back={{ href: "/app/staff", label: "Back to staff" }} icon={UserRound} title={member.profiles.full_name || "Unnamed"} description={member.profiles.email ?? undefined} />
      {member.user_id === user.id ? (
        <Card icon={KeyRound} title="Access"><p>You cannot change your own access. Ask another owner.</p></Card>
      ) : (
        <>
          <Card icon={KeyRound} title="Access">
            <MemberAccessForm key={member.role_id} clinicId={clinic.id} memberId={member.id} roleId={member.role_id} status={member.status} roles={roles.map(({ id: roleId, name }) => ({ id: roleId, name }))} />
          </Card>
          <Card icon={SlidersHorizontal} accent="var(--color-lavender)" title="Individual permissions" description="Exceptions to the role, for this person only.">
            <PermissionOverrides
              clinicId={clinic.id}
              memberId={member.id}
              permissions={permissions.map((permission) => ({ ...permission, isInRole: rolePermissions.has(permission.key), effect: effects.get(permission.key) ?? null }))}
            />
          </Card>
        </>
      )}
      <Card icon={Stethoscope} accent="var(--color-teal)" title="Doctor details">
        <DoctorProfileForm
          specialties={specialties}
          isDisabled={!clinic.isWritable}
          values={{
            clinicId: clinic.id,
            memberId: member.id,
            active: doctor?.active ?? false,
            specialtyId: doctor?.specialty_id ?? "",
            registrationNumber: doctor?.registration_number ?? "",
            qualifications: doctor?.qualifications ?? "",
          }}
        />
      </Card>
    </>
  );
}
