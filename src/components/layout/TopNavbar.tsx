"use client";

import { CalendarDays, ChevronRight } from "lucide-react";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import { MobileNavigation, type SidebarProps } from "@/components/layout/AppSidebar";
import { findActiveItem } from "@/components/layout/NavLinks";
import { UserMenu } from "@/components/layout/UserMenu";

export function TopNavbar({ userEmail, today, ...navigation }: SidebarProps & { userEmail: string; today: string }): ReactElement {
  const active = findActiveItem(navigation.navItems, usePathname());
  return (
    <header className="sticky top-0 z-30 flex h-17 items-center gap-2 border-b border-line bg-surface/85 px-3 backdrop-blur-md sm:px-6 print:hidden">
      <MobileNavigation {...navigation} />
      <p className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate text-muted">{navigation.title}</span>
        {active ? <><ChevronRight aria-hidden="true" size={14} className="shrink-0 text-muted" /><span className="font-semibold whitespace-nowrap">{active.label}</span></> : null}
      </p>
      <p className="hidden items-center gap-2 rounded-full bg-background px-3.5 py-2 text-xs font-medium text-muted md:flex"><CalendarDays aria-hidden="true" size={15} className="text-secondary" />{today}</p>
      <UserMenu email={userEmail} />
    </header>
  );
}
