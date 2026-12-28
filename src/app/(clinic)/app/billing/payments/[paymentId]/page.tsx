import { Banknote, Undo2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { PrintButton } from "@/components/shared/PrintButton";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { ReceiptSheet } from "@/features/billing/components/ReceiptSheet";
import { RefundForm } from "@/features/billing/components/RefundForm";
import { openPayment } from "@/features/billing/repositories/billing.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

// Without a name: this title becomes the suggested file name of a PDF.
export const metadata: Metadata = { title: "Receipt" };

export default async function PaymentPage({ params }: { params: Promise<{ paymentId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("invoices.read")) return <NoAccess />;
  const payment = await openPayment(clinic.id, (await params).paymentId);
  if (!payment) notFound();
  const refundable = payment.invoices.filter(({ refundable_minor }) => refundable_minor > 0).map((invoice) => ({ id: invoice.id, number: invoice.number, limitMinor: invoice.refundable_minor }));
  const canRefund = refundable.length > 0 && clinic.permissions.has("refunds.approve");
  return (
    <>
      <div className="print:hidden"><PageHeader icon={Banknote} title={payment.issued.patient.name} description={payment.number} back={{ href: "/app/billing/payments", label: "Payments" }} /></div>
      <div className="print:hidden"><PrintButton /></div>
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.7fr_1fr] print:block">
        <ReceiptSheet payment={payment} timezone={clinic.timezone} />
        <aside aria-label="Invoices and refunds" className="space-y-6 print:hidden">
          <Card title="Paid for">
            <ul className="space-y-2">{payment.invoices.map((invoice) => <li key={invoice.id} className="flex justify-between gap-4"><Link className="link" href={`/app/billing/invoices/${invoice.id}`}>{invoice.number}</Link><span className="tabular-nums">{formatMoney(invoice.amount_minor)}</span></li>)}</ul>
          </Card>
          {payment.refunds.length > 0 ? (
            <Card title="Refunds" icon={Undo2} accent="var(--color-coral)">
              <ul className="divide-y divide-line">
                {payment.refunds.map((refund) => (
                  <li key={refund.id} className="py-3 first:pt-0">
                    <p className="flex justify-between gap-4 font-semibold"><span>{refund.number}</span><span className="tabular-nums">{formatMoney(refund.amount_minor)}</span></p>
                    <p className="break-words">{refund.reason}</p>
                    <p className="text-xs text-muted">{refund.refunded_by}, {formatDateTime(refund.refunded_at, clinic.timezone)}{refund.reference ? `, ${refund.reference}` : ""}</p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {canRefund ? <Card title="Give money back" icon={Undo2} accent="var(--color-amber)"><Disclosure key={payment.refunds.length} label="Record a refund"><RefundForm clinicId={clinic.id} paymentId={payment.id} method={payment.method} invoices={refundable} /></Disclosure></Card> : null}
        </aside>
      </div>
    </>
  );
}
