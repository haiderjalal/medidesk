import { LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { CATEGORY_LABELS, SUPPORT_STATUS } from "@/features/support/labels";
import { listPlatformSupport } from "@/features/support/repositories/support.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { firstValue, parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Support" };

const BASE = "/platform/support";
const PAGE_SIZE = 25;

export default async function PlatformSupportPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const query = await searchParams;
  const showAll = firstValue(query.show) === "all";
  const page = parsePage(query.page);
  const { items, total } = await listPlatformSupport(!showAll, { page, pageSize: PAGE_SIZE });
  return (
    <>
      <PageHeader icon={LifeBuoy} title="Support" description="Requests from clinics." />
      <nav aria-label="Show" className="flex gap-2">
        <Button asChild variant={showAll ? "outline" : "primary"}><Link href={BASE} aria-current={showAll ? undefined : "page"}>Waiting</Link></Button>
        <Button asChild variant={showAll ? "primary" : "outline"}><Link href={`${BASE}?show=all`} aria-current={showAll ? "page" : undefined}>All</Link></Button>
      </nav>
      {items.length === 0 ? <StateMessage icon={LifeBuoy} title={showAll ? "No requests" : "Nobody is waiting"} /> : (
        <Card>
          <ul className="divide-y divide-line">
            {items.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link className="link font-semibold break-words" href={`${BASE}/${request.id}`}>{request.subject}</Link>
                  <p className="text-xs text-muted">{request.clinic}, {CATEGORY_LABELS[request.category]}, {formatDateTime(request.updated_at, DEFAULT_TIMEZONE)}</p>
                </div>
                <StatusBadge {...SUPPORT_STATUS[request.status]} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath={BASE} params={showAll ? { show: "all" } : undefined} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
