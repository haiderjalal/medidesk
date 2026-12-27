import type { ReactElement, ReactNode } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { getClinicNav } from "@/config/navigation";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";

export default async function ClinicLayout({ children }: { children: ReactNode }): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  return (
    <AppShell
      title={clinic.name}
      subtitle={clinic.roleName}
      userEmail={user.email}
      navItems={getClinicNav(clinic.permissions)}
      banner={
        clinic.isWritable ? null : (
          <p role="status" className="bg-warning-soft px-4 py-3 text-warning-text sm:px-6">
            This clinic is read-only because its subscription is not active. You can still view everything.
          </p>
        )
      }
    >
      {children}
    </AppShell>
  );
}
