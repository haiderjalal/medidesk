import { Banknote } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { METHOD_LABELS } from "@/features/billing/labels";
import { listMoneyMovements } from "@/features/billing/repositories/billing.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Payments" };

const PAGE_SIZE = 20;
const BASE = "/app/billing/payments";

export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("invoices.read")) return <NoAccess />;
  const page = parsePage(query.page);
  const { items, total } = await listMoneyMovements(clinic.id, { page, pageSize: PAGE_SIZE });
  return (
    <>
      <PageHeader icon={Banknote} title="Payments" description="Money received and refunded, latest first." />
      {items.length === 0 ? <StateMessage icon={Banknote} title="No payments yet">Take one from <Link className="link" href="/app/billing/invoices?show=unpaid">an unpaid invoice</Link>.</StateMessage> : (
        <Card>
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const isRefund = item.kind === "refund";
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <Link className="link font-semibold break-words" href={`${BASE}/${item.payment_id}`}>{item.patient_name}</Link>
                    <p className="text-xs text-muted">{[item.number, METHOD_LABELS[item.method], formatDateTime(item.happened_at, clinic.timezone), item.person_name].join(" · ")}</p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatMoney(isRefund ? -item.amount_minor : item.amount_minor)}</p>
                  <StatusBadge tone={isRefund ? "warning" : "success"} label={isRefund ? "Refund" : "Received"} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Pagination basePath={BASE} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
