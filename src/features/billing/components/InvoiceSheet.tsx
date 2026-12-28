import type { ReactElement } from "react";

import { BillingSheet, SheetTotals } from "@/features/billing/components/BillingSheet";
import type { BillingParties, Invoice } from "@/features/billing/repositories/billing.repository";
import { formatDate } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

interface InvoiceSheetProps {
  invoice: Invoice;
  number: string;
  parties: BillingParties;
  issuedAt: string;
  timezone: string;
}

export function InvoiceSheet({ invoice, number, parties, issuedAt, timezone }: InvoiceSheetProps): ReactElement {
  const isCancelled = invoice.status === "voided";
  return (
    <BillingSheet title="Invoice" number={number} date={formatDate(issuedAt, timezone)} parties={parties} isCancelled={isCancelled}>
      {isCancelled ? <p className="mt-4 rounded-lg border-2 border-danger-text px-3 py-2 font-bold text-danger-text">CANCELLED. Nothing is owed on this invoice.</p> : null}
      {invoice.doctor_name ? <p className="mt-4">Doctor: <span className="font-semibold">{invoice.doctor_name}</span></p> : null}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead><tr className="border-b border-line text-xs text-muted print:text-foreground"><th scope="col" className="py-2 text-start">For</th><th scope="col" className="px-2 py-2 text-end sm:px-3">Qty</th><th scope="col" className="px-2 py-2 text-end sm:px-3">Price</th><th scope="col" className="py-2 text-end">Amount</th></tr></thead>
          <tbody>
            {invoice.items.map((item, index) => (
              <tr key={index} className="break-inside-avoid border-b border-line align-top">
                <td dir="auto" className="py-2.5 font-medium break-words">{item.description}</td>
                <td className="px-2 py-2.5 sm:px-3 text-end">{item.quantity}</td>
                <td className="px-2 py-2.5 sm:px-3 text-end whitespace-nowrap">{formatMoney(item.unitPriceMinor)}</td>
                <td className="py-2.5 text-end whitespace-nowrap">{formatMoney(item.quantity * item.unitPriceMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <SheetTotals
        rows={[
          ...(invoice.discount_minor > 0 ? [["Before discount", formatMoney(invoice.subtotal_minor)], ["Discount", formatMoney(-invoice.discount_minor)]] as [string, string][] : []),
          ...(invoice.tax_minor > 0 ? [["Tax", formatMoney(invoice.tax_minor)]] as [string, string][] : []),
          ["Total", formatMoney(invoice.total_minor), true],
          ...(isCancelled ? [] : [["Paid so far", formatMoney(invoice.paid_minor)], ["Left to pay", formatMoney(invoice.total_minor - invoice.paid_minor), true]] as [string, string, boolean?][]),
        ]}
      />
      {invoice.note ? <p dir="auto" className="mt-6 border-t border-line pt-4 leading-relaxed break-words">{invoice.note}</p> : null}
    </BillingSheet>
  );
}
