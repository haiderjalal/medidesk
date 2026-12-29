import { Banknote } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { Card } from "@/components/ui/card";
import { PaymentRows } from "@/features/subscriptions/components/PaymentRows";
import { listSubscriptionPayments } from "@/features/subscriptions/repositories/subscription.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Subscription payments" };

const PAGE_SIZE = 25;

export default async function PlatformPaymentsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const page = parsePage((await searchParams).page);
  const { items, total } = await listSubscriptionPayments(null, { page, pageSize: PAGE_SIZE });
  return (
    <>
      <PageHeader icon={Banknote} title="Payments" description="From clinics, for their subscriptions. Record a new one on the clinic's page." />
      <Card><PaymentRows payments={items} showClinic /></Card>
      <Pagination basePath="/platform/payments" page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
