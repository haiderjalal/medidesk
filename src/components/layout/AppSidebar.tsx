"use client";

import { ChevronsUpDown, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Link from "next/link";
import { Dialog, Tooltip } from "radix-ui";
import { useState, type ReactElement } from "react";

import { Logo } from "@/components/brand/Logo";
import { NavLinks, type NavItem } from "@/components/layout/NavLinks";
import { Avatar } from "@/components/shared/Avatar";
import { DIALOG_OVERLAY } from "@/components/ui/dialogStyles";
import { SIDEBAR_COOKIE } from "@/config/sidebar";
import { cn } from "@/lib/utils";

export interface SidebarProps {
  title: string;
  subtitle: string;
  navItems: NavItem[];
}

function rememberCollapsed(isCollapsed: boolean): void {
  document.cookie = `${SIDEBAR_COOKIE}=${isCollapsed ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
}

function SidebarContent({ title, subtitle, navItems, isCollapsed = false, onNavigate }: SidebarProps & { isCollapsed?: boolean; onNavigate?: () => void }): ReactElement {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4"><NavLinks items={navItems} isCollapsed={isCollapsed} onNavigate={onNavigate} /></div>
      <div className="border-t border-line p-3">
        <Link
          href="/select-clinic"
          onClick={onNavigate}
          className={cn("flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-secondary/8", isCollapsed && "justify-center")}
        >
          <Avatar name={title} className="rounded-xl" />
          <span className={cn("min-w-0 flex-1", isCollapsed && "sr-only")}>
            <span className="block truncate font-semibold">{title}</span>
            <span className="block truncate text-xs text-muted">{subtitle}</span>
            <span className="sr-only">Switch clinic</span>
          </span>
          {isCollapsed ? null : <ChevronsUpDown aria-hidden="true" size={16} className="shrink-0 text-muted" />}
        </Link>
      </div>
    </>
  );
}

export function AppSidebar({ startsCollapsed, ...props }: SidebarProps & { startsCollapsed: boolean }): ReactElement {
  const [isCollapsed, setIsCollapsed] = useState(startsCollapsed);
  const toggle = (): void => {
    rememberCollapsed(!isCollapsed);
    setIsCollapsed(!isCollapsed);
  };
  const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <Tooltip.Provider delayDuration={150}>
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-line bg-surface transition-[width] duration-250 lg:flex print:hidden", isCollapsed ? "w-20" : "w-66")}>
        <div className={cn("flex h-17 items-center border-b border-line px-4", isCollapsed ? "justify-center" : "justify-between")}>
          {isCollapsed ? null : <Logo />}
          <button type="button" onClick={toggle} aria-expanded={!isCollapsed} aria-label="Sidebar" className="flex size-10 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-secondary/8 hover:text-primary">
            <ToggleIcon aria-hidden="true" size={20} />
          </button>
        </div>
        <SidebarContent {...props} isCollapsed={isCollapsed} />
      </aside>
    </Tooltip.Provider>
  );
}

export function MobileNavigation(props: SidebarProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
      <Dialog.Trigger aria-label="Open menu" className="flex size-11 cursor-pointer items-center justify-center rounded-xl text-primary hover:bg-secondary/8 lg:hidden">
        <Menu aria-hidden="true" size={22} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={DIALOG_OVERLAY} />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 start-0 z-50 flex w-72 max-w-[85vw] animate-drawer flex-col bg-surface shadow-lift">
          <div className="flex h-17 items-center justify-between border-b border-line px-4">
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <Logo />
            <Dialog.Close aria-label="Close menu" className="flex size-11 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-secondary/8"><X aria-hidden="true" size={20} /></Dialog.Close>
          </div>
          <Tooltip.Provider><SidebarContent {...props} onNavigate={() => setIsOpen(false)} /></Tooltip.Provider>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
