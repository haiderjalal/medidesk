import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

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
      <PageHeader title="Clinics" description={`${total} registered`} />
      {clinics.length === 0 ? <StateMessage title="No clinics on this page" /> : (
        <Card>
          <ul className="divide-y divide-line">
            {clinics.map((clinic) => (
              <li key={clinic.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <Link className="font-medium text-primary underline" href={`/platform/clinics/${clinic.id}`}>{clinic.name}</Link>
                  <p className="text-xs text-muted">{[clinic.city, `registered ${formatDate(clinic.created_at, DEFAULT_TIMEZONE)}`].filter(Boolean).join(", ")}</p>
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
