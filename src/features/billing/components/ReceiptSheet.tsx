import type { ReactElement } from "react";

import { BillingSheet, SheetTotals } from "@/features/billing/components/BillingSheet";
import { METHOD_LABELS } from "@/features/billing/labels";
import type { Payment } from "@/features/billing/repositories/billing.repository";
import { formatDate, formatDateTime } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

export function ReceiptSheet({ payment, timezone }: { payment: Payment; timezone: string }): ReactElement {
  const refunded = payment.refunds.reduce((sum, { amount_minor }) => sum + amount_minor, 0);
  return (
    <BillingSheet title="Receipt" number={payment.number} date={formatDateTime(payment.received_at, timezone)} parties={payment.issued}>
      <dl className="mt-4 grid gap-4 sm:grid-cols-3 print:grid-cols-3">
        {([["Paid by", METHOD_LABELS[payment.method]], ["Reference", payment.reference], ["Received by", payment.received_by]] as const).filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="min-w-0"><dt className="text-xs text-muted print:text-foreground">{label}</dt><dd className="font-semibold break-words">{value}</dd></div>
        ))}
      </dl>
      <ul className="mt-5 border-t border-line tabular-nums">
        {payment.invoices.map((invoice) => <li key={invoice.id} className="flex justify-between gap-6 border-b border-line py-2.5"><span>For invoice {invoice.number}</span><span>{formatMoney(invoice.amount_minor)}</span></li>)}
      </ul>
      <SheetTotals rows={[["Received", formatMoney(payment.amount_minor), true]]} />
      {refunded > 0 ? (
        <div className="mt-6 break-inside-avoid border-t border-line pt-4">
          <p className="font-bold">Refunded</p>
          <ul className="mt-1 tabular-nums">{payment.refunds.map((refund) => <li key={refund.id} className="flex justify-between gap-6 py-1"><span>{refund.number}, {formatDate(refund.refunded_at, timezone)}, {METHOD_LABELS[refund.method]}</span><span>{formatMoney(-refund.amount_minor)}</span></li>)}</ul>
          <SheetTotals rows={[["Kept by the clinic", formatMoney(payment.amount_minor - refunded), true]]} />
        </div>
      ) : null}
    </BillingSheet>
  );
}
