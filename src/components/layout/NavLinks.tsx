"use client";

import { Armchair, BadgeCheck, CreditCard, Download, LifeBuoy, NotebookPen, Banknote, Building2, ChartNoAxesColumn, ReceiptText, ClipboardList, ClipboardPen, Pill, CalendarCheck, CalendarDays, Clock, ContactRound, HandCoins, Eye, Hospital, CalendarClock, Globe, Mail, LayoutDashboard, MapPin, ScrollText, ShieldCheck, Stethoscope, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip } from "radix-ui";
import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

/** Named, because a server component cannot pass an icon component to this one. */
const ICONS = {
  dashboard: LayoutDashboard,
  calendar: CalendarDays,
  appointments: CalendarCheck,
  queue: Armchair,
  consultations: ClipboardPen,
  medicines: Pill,
  services: HandCoins,
  hours: Clock,
  patients: ContactRound,
  access: Eye,
  invoices: ReceiptText,
  payments: Banknote,
  reports: ChartNoAxesColumn,
  staff: Users,
  roles: ShieldCheck,
  clinic: Building2,
  locations: MapPin,
  specialties: Stethoscope,
  audit: ScrollText,
  export: Download,
  clinics: Hospital,
  requests: CalendarClock,
  publicPage: Globe,
  emails: Mail,
  forms: ClipboardList,
  templates: NotebookPen,
  plans: CreditCard,
  support: LifeBuoy,
  subscription: BadgeCheck,
} as const;

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  group: string;
}

interface NavLinksProps {
  items: NavItem[];
  isCollapsed?: boolean;
  onNavigate?: () => void;
}

/** The most specific match wins, so a settings page does not also highlight its parent. */
export function findActiveItem(items: NavItem[], pathname: string): NavItem | undefined {
  return items
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export function NavLinks({ items, isCollapsed = false, onNavigate }: NavLinksProps): ReactElement {
  const active = findActiveItem(items, usePathname());
  const groups = [...new Set(items.map(({ group }) => group))];
  return (
    <nav aria-label="Main" className="space-y-5">
      {groups.map((group) => (
        <div key={group}>
          <p className={cn("mb-1.5 px-3 text-xs font-semibold text-muted", isCollapsed && "sr-only")}>{group}</p>
          <ul className="space-y-1">
            {items.filter((item) => item.group === group).map((item) => {
              const Icon = ICONS[item.icon];
              return (
                <li key={item.href}>
                  <Tooltip.Root open={isCollapsed ? undefined : false}>
                    <Tooltip.Trigger asChild>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={item === active ? "page" : undefined}
                        className={cn(
                          "flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium whitespace-nowrap transition duration-200",
                          isCollapsed && "justify-center",
                          item === active ? "bg-brand text-white shadow-card" : "text-foreground hover:bg-secondary/8 hover:text-primary",
                        )}
                      >
                        <Icon aria-hidden="true" size={20} strokeWidth={1.9} className="shrink-0" />
                        <span className={isCollapsed ? "sr-only" : undefined}>{item.label}</span>
                      </Link>
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content side="right" sideOffset={10} className="z-50 animate-fade rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-medium text-white">{item.label}</Tooltip.Content>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
