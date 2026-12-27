import { cookies } from "next/headers";
import type { ReactElement, ReactNode } from "react";

import { MedicalFloatingBackground } from "@/components/brand/MedicalFloatingBackground";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { IdleSignOut } from "@/components/layout/IdleSignOut";
import type { NavItem } from "@/components/layout/NavLinks";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { SIDEBAR_COOKIE } from "@/config/sidebar";
import { formatToday } from "@/lib/dates/format";

interface AppShellProps {
  title: string;
  subtitle: string;
  userEmail: string;
  timezone: string;
  navItems: NavItem[];
  banner?: ReactNode;
  children: ReactNode;
}

export async function AppShell({ title, subtitle, userEmail, timezone, navItems, banner, children }: AppShellProps): Promise<ReactElement> {
  // Read here so a collapsed sidebar does not flash open while the page loads.
  const startsCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";
  const navigation = { title, subtitle, navItems };
  return (
    <div className="relative isolate flex min-h-dvh">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>
      <IdleSignOut />
      <MedicalFloatingBackground variant="dashboard" className="fixed" />
      <AppSidebar {...navigation} startsCollapsed={startsCollapsed} />
      <div className="min-w-0 flex-1">
        <TopNavbar {...navigation} userEmail={userEmail} today={formatToday(timezone)} />
        {banner}
        <main id="content" className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
