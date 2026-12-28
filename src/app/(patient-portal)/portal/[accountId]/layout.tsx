import type { ReactElement, ReactNode } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { getPortalNav } from "@/config/navigation";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { listMyPortals } from "@/features/portal/repositories/portal.repository";
import { requirePageUser } from "@/lib/auth/guards";

interface PortalLayoutProps {
  children: ReactNode;
  params: Promise<{ accountId: string }>;
}

export default async function PortalLayout({ children, params }: PortalLayoutProps): Promise<ReactElement> {
  const { accountId } = await params;
  const [user, portal, portals] = await Promise.all([requirePageUser(`/portal/${accountId}`), requirePagePortal(accountId), listMyPortals()]);
  return (
    <AppShell title={portal.clinic.name} subtitle={portal.patient.full_name} userEmail={user.email} timezone={portal.clinic.timezone} navItems={getPortalNav(portal.id, portals.length > 1)}>
      {children}
    </AppShell>
  );
}
