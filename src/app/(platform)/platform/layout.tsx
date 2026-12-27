import type { ReactElement, ReactNode } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { PLATFORM_NAV } from "@/config/navigation";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";

export default async function PlatformLayout({ children }: { children: ReactNode }): Promise<ReactElement> {
  const user = await requirePagePlatformAdmin();
  return <AppShell title="Platform administration" subtitle="No access to clinical records" userEmail={user.email} timezone={DEFAULT_TIMEZONE} navItems={PLATFORM_NAV}>{children}</AppShell>;
}
