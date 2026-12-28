import { ChartNoAxesColumn } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { PrintButton } from "@/components/shared/PrintButton";
import { cn } from "@/lib/utils";
import type { PermissionKey } from "@/lib/permissions/keys";

const REPORTS: { href: string; label: string; permission?: PermissionKey }[] = [
  { href: "/app/reports", label: "Money" },
  { href: "/app/reports/activity", label: "Visits and services" },
  { href: "/app/reports/unpaid", label: "Unpaid", permission: "patients.read" },
  { href: "/app/reports/clinical", label: "Diagnoses and procedures", permission: "consultations.read" },
];

interface ReportHeaderProps {
  current: string;
  description: string;
  permissions: ReadonlySet<PermissionKey>;
}

export function ReportHeader({ current, description, permissions }: ReportHeaderProps): ReactElement {
  return (
    <>
      <PageHeader icon={ChartNoAxesColumn} title="Reports" description={description} action={<PrintButton />} />
      <nav aria-label="Reports" className="flex gap-1 overflow-x-auto border-b border-line print:hidden">
        {REPORTS.filter(({ permission }) => !permission || permissions.has(permission)).map(({ href, label }) => (
          <Link key={href} href={href} aria-current={href === current ? "page" : undefined} className={cn("border-b-2 px-3.5 py-3 font-semibold whitespace-nowrap transition", href === current ? "border-secondary text-primary" : "border-transparent text-muted hover:text-foreground")}>{label}</Link>
        ))}
      </nav>
    </>
  );
}
