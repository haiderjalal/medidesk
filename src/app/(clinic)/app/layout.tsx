import { Lock } from "lucide-react";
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
      timezone={clinic.timezone}
      navItems={getClinicNav(clinic.permissions)}
      banner={
        clinic.isWritable ? null : (
          <p role="status" className="flex items-center gap-2.5 border-b border-warning/40 print:hidden bg-warning-soft px-4 py-3 font-medium text-warning-text sm:px-6">
            <Lock aria-hidden="true" size={18} className="shrink-0" />
            This clinic is read-only because its subscription is not active. You can still view everything.
          </p>
        )
      }
    >
      {children}
    </AppShell>
  );
}
