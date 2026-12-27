import Link from "next/link";
import type { ReactElement, ReactNode } from "react";

import { IdleSignOut } from "@/components/layout/IdleSignOut";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { NavLinks, type NavItem } from "@/components/layout/NavLinks";

interface AppShellProps {
  title: string;
  subtitle: string;
  userEmail: string;
  navItems: NavItem[];
  banner?: ReactNode;
  children: ReactNode;
}

export function AppShell({ title, subtitle, userEmail, navItems, banner, children }: AppShellProps): ReactElement {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-surface focus:p-3">Skip to content</a>
      <IdleSignOut />
      <aside className="border-b border-line bg-surface p-3 lg:border-e lg:border-b-0">
        <p className="px-3 py-2 text-lg font-semibold text-primary">MediDesk</p>
        <NavLinks items={navItems} label="Main" />
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-6">
          <div>
            <p className="font-semibold">{title}</p>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted">{userEmail}</span>
            <Link className="rounded-lg px-3 py-2.5 font-medium hover:bg-line/50" href="/select-clinic">Switch clinic</Link>
            <Link className="rounded-lg px-3 py-2.5 font-medium hover:bg-line/50" href="/account/security">Security</Link>
            <LogoutButton />
          </div>
        </header>
        {banner}
        <main id="content" className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
