"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
}

export function NavLinks({ items, label }: { items: NavItem[]; label: string }): ReactElement {
  const pathname = usePathname();
  // The most specific match wins, so a settings page does not also highlight its parent.
  const active = items
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav aria-label={label}>
      <ul className="flex gap-1 overflow-x-auto p-1 lg:flex-col">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item === active ? "page" : undefined}
              className={cn("block rounded-lg px-3 py-2.5 font-medium whitespace-nowrap", item === active ? "bg-primary text-white" : "hover:bg-background")}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
