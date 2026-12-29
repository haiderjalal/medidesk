import { Hospital } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { Avatar } from "@/components/shared/Avatar";
import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { listClinics } from "@/features/platform-admin/repositories/platform.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Clinics" };

const PAGE_SIZE = 25;

export default async function PlatformClinicsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  // Checked here too: a layout is not re-run on every navigation.
  await requirePagePlatformAdmin();
  const page = parsePage((await searchParams).page);
  const { clinics, total } = await listClinics(page, PAGE_SIZE);
  return (
    <>
      <PageHeader icon={Hospital} title="Clinics" description={`${total} registered`} />
      {clinics.length === 0 ? <StateMessage icon={Hospital} title="No clinics on this page" /> : (
        <Card>
          <ul className="divide-y divide-line">
            {clinics.map((clinic) => (
              <li key={clinic.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={clinic.name} className="rounded-xl" />
                  <div className="min-w-0">
                  <Link className="link" href={`/platform/clinics/${clinic.id}`}>{clinic.name}</Link>
                  <p className="text-xs text-muted">{[clinic.city, clinic.subscriptions[0]?.plan.name, `registered ${formatDate(clinic.created_at, DEFAULT_TIMEZONE)}`].filter(Boolean).join(", ")}</p>
                  </div>
                </div>
                <StatusBadge tone={clinic.status === "active" ? "success" : "danger"} label={clinic.status === "active" ? "Active" : "Suspended"} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath="/platform/clinics" page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
