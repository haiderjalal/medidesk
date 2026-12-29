import { Banknote, CalendarClock, Hospital, LayoutDashboard, LifeBuoy, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { getPlatformOverview } from "@/features/platform-admin/repositories/platform.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Overview" };

export default async function PlatformOverviewPage(): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const overview = await getPlatformOverview();
  return (
    <>
      <PageHeader icon={LayoutDashboard} title="Overview" description={`${overview.new_this_month} new ${overview.new_this_month === 1 ? "clinic" : "clinics"} this month`} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard label="Paying" value={overview.paying} detail="Clinics on a paid plan" icon={Hospital} accent="#16A085" href="/platform/clinics" />
        <StatCard label="On trial" value={overview.trial} detail="Not paying yet" icon={CalendarClock} accent="#4F9CF9" href="/platform/clinics" />
        <StatCard label="Lapsed" value={overview.lapsed} detail={`Read-only, and ${overview.suspended} suspended`} icon={TriangleAlert} accent="#F07878" href="/platform/clinics" />
        <StatCard label="Support" value={overview.open_support} detail="Waiting for an answer" icon={LifeBuoy} accent="#9277E8" href="/platform/support" />
        <StatCard label="Received" value={formatMoney(overview.received_this_month_minor)} detail="Recorded this month" icon={Banknote} accent="#F0A33A" href="/platform/payments" />
      </div>
      <Card title="Ending within 14 days" icon={CalendarClock} accent="var(--color-amber)">
        {overview.ending_soon.length === 0 ? <p className="text-muted">None.</p> : (
          <ul className="divide-y divide-line">
            {overview.ending_soon.map((clinic) => (
              <li key={clinic.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link className="link font-semibold" href={`/platform/clinics/${clinic.id}`}>{clinic.name}</Link>
                <span className="flex items-center gap-3"><StatusBadge tone={clinic.state === "trial" ? "neutral" : "success"} label={clinic.state === "trial" ? "Trial" : "Paying"} />{formatDate(clinic.expires_at, DEFAULT_TIMEZONE)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
