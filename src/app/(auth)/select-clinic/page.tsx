import { Hospital } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { IdleSignOut } from "@/components/layout/IdleSignOut";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { StateMessage } from "@/components/shared/StateMessage";
import { ClinicPicker } from "@/features/clinics/components/ClinicPicker";
import { listMemberships } from "@/features/clinics/repositories/clinic.repository";
import { listMyPortals } from "@/features/portal/repositories/portal.repository";
import { isPlatformAdmin, requirePageUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Choose a clinic" };

export default async function SelectClinicPage(): Promise<ReactElement> {
  const user = await requirePageUser();
  const [memberships, isAdmin, portals] = await Promise.all([listMemberships(user.id), isPlatformAdmin(), listMyPortals()]);
  return (
    <>
      <IdleSignOut />
      <AuthCard icon={Hospital} title="Choose a clinic">
        {memberships.length > 0 ? (
          <ClinicPicker clinics={memberships.map(({ clinic, role }) => ({ ...clinic, roleName: role.name }))} />
        ) : (
          <StateMessage title="You do not belong to a clinic yet" />
        )}
        <p className="mt-4"><Link className="link" href="/onboarding">Set up another clinic</Link></p>
        {portals.length > 0 ? <p className="mt-2"><Link className="link" href="/portal">Open my patient portal</Link></p> : null}
        {isAdmin ? <p className="mt-2"><Link className="link" href="/platform/clinics">Open platform administration</Link></p> : null}
      </AuthCard>
      <div className="text-center"><LogoutButton /></div>
    </>
  );
}
