import Link from "next/link";
import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { describeInvoice, getBalance } from "@/features/billing/labels";
import type { InvoiceSummary } from "@/features/billing/repositories/billing.repository";
import { formatDateTime } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

interface InvoiceListProps {
  invoices: InvoiceSummary[];
  timezone: string;
  /** Left out where the page is already about one patient. */
  showPatient?: boolean;
}

export function InvoiceList({ invoices, timezone, showPatient = false }: InvoiceListProps): ReactElement {
  return (
    <ul className="divide-y divide-line">
      {invoices.map((invoice) => {
        const balance = getBalance(invoice);
        const number = invoice.number ?? "Draft invoice";
        return (
          <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-48">
              <Link className="link font-semibold break-words" href={`/app/billing/invoices/${invoice.id}`}>{showPatient ? invoice.patientName : number}</Link>
              <p className="text-xs text-muted">{[...(showPatient ? [number, invoice.patientNumber] : []), formatDateTime(invoice.date, timezone)].join(" · ")}</p>
            </div>
            <div className="text-end tabular-nums">
              <p className="font-semibold">{formatMoney(invoice.totalMinor)}</p>
              {balance > 0 && balance < invoice.totalMinor ? <p className="text-xs text-muted">{formatMoney(balance)} left to pay</p> : null}
            </div>
            <StatusBadge {...describeInvoice(invoice)} />
          </li>
        );
      })}
    </ul>
  );
}
