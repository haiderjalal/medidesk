import Link from "next/link";
import type { CSSProperties, ReactElement } from "react";

import { AccentIcon } from "@/components/ui/accent-icon";
import type { IconComponent } from "@/config/specialties";

interface StatCardProps {
  label: string;
  /** Text for amounts of money. */
  value: number | string;
  detail: string;
  icon: IconComponent;
  accent: string;
  href: string;
}

export function StatCard({ label, value, detail, icon, accent, href }: StatCardProps): ReactElement {
  return (
    <Link
      href={href}
      style={{ "--accent": accent } as CSSProperties}
      className="group relative overflow-hidden rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-card transition duration-200 before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-(--accent) hover:-translate-y-0.75 hover:shadow-lift"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium text-muted">{label}</p>
        <AccentIcon icon={icon} accent={accent} className="size-9 transition-transform sm:size-10 duration-200 group-hover:scale-110" />
      </div>
      <p className="mt-1 font-heading text-3xl font-extrabold data-money:text-xl sm:data-money:text-2xl" data-money={typeof value === "string" ? "" : undefined}>{value}</p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
    </Link>
  );
}
