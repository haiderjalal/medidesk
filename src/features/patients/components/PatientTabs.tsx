"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

export function PatientTabs({ tabs }: { tabs: { href: string; label: string }[] }): ReactElement {
  const pathname = usePathname();
  return (
    <nav aria-label="Patient record" className="flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={cn("min-h-11 border-b-2 border-transparent px-4 py-2.5 font-semibold whitespace-nowrap text-muted hover:text-primary", pathname === href && "border-secondary text-primary")}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
