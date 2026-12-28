import { Banknote, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { PrintButton } from "@/components/shared/PrintButton";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { CancelInvoiceButton } from "@/features/billing/components/CancelInvoiceButton";
import { InvoiceEditor } from "@/features/billing/components/InvoiceEditor";
import { InvoiceSheet } from "@/features/billing/components/InvoiceSheet";
import { PaymentForm } from "@/features/billing/components/PaymentForm";
import { getEditorChoices } from "@/features/billing/editorChoices";
import { describeInvoice, getBalance, METHOD_LABELS } from "@/features/billing/labels";
import { openInvoice } from "@/features/billing/repositories/billing.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

// Without a name: this title becomes the suggested file name of a PDF.
export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ invoiceId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("invoices.read")) return <NoAccess />;
  const invoice = await openInvoice(clinic.id, (await params).invoiceId);
  if (!invoice) notFound();
  const amounts = { status: invoice.status, totalMinor: invoice.total_minor, paidMinor: invoice.paid_minor };
  const canCreate = clinic.permissions.has("invoices.create");
  const header = (
    <div className="print:hidden">
      <PageHeader
        icon={ReceiptText}
        title={invoice.patient.name}
        description={invoice.number ?? "Draft invoice"}
        back={clinic.permissions.has("patients.read") ? { href: `/app/patients/${invoice.patient_id}/billing`, label: "Patient's billing" } : { href: "/app/billing/invoices", label: "Invoices" }}
        action={<StatusBadge {...describeInvoice(amounts)} />}
      />
    </div>
  );

  if (!invoice.issued || !invoice.number || !invoice.issued_at) {
    if (!canCreate) {
      return <>{header}<Notice tone="warning">This is a draft of {formatMoney(invoice.total_minor)}. It may still change, and nothing is owed yet.</Notice></>;
    }
    const { services, doctors } = await getEditorChoices(clinic.id, invoice.doctor_id);
    return (
      <>
        {header}
        <InvoiceEditor
          clinicId={clinic.id}
          services={services}
          doctors={doctors}
          draft={{
            id: invoice.id, revision: invoice.revision, patient: { id: invoice.patient_id, ...invoice.patient }, appointmentId: invoice.appointment_id, doctorId: invoice.doctor_id,
            items: invoice.items, discountMinor: invoice.discount_minor, discountReason: invoice.discount_reason, note: invoice.note,
          }}
        />
      </>
    );
  }

  const balance = getBalance(amounts);
  const canPay = balance > 0 && clinic.permissions.has("payments.record");
  return (
    <>
      {header}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <PrintButton />
        {invoice.status === "issued" && canCreate && invoice.paid_minor === 0 ? <CancelInvoiceButton clinicId={clinic.id} invoiceId={invoice.id} /> : null}
      </div>
      {invoice.voided_at ? <div className="print:hidden"><Notice tone="danger">Cancelled by {invoice.voided_by}, {formatDateTime(invoice.voided_at, clinic.timezone)}: {invoice.void_reason}</Notice></div> : null}
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.7fr_1fr] print:block">
        <InvoiceSheet invoice={invoice} number={invoice.number} parties={invoice.issued} issuedAt={invoice.issued_at} timezone={clinic.timezone} />
        <aside aria-label="Payments and details" className="space-y-6 print:hidden">
          {canPay ? <Card title="Take a payment" icon={Banknote} accent="var(--color-teal)"><PaymentForm key={invoice.paid_minor} clinicId={clinic.id} patientId={invoice.patient_id} invoices={[{ id: invoice.id, number: invoice.number, limitMinor: balance }]} /></Card> : null}
          <Card title="Payments" icon={ReceiptText} accent="var(--color-lavender)">
            {invoice.payments.length === 0 ? <p className="text-muted">None yet.</p> : (
              <ul className="divide-y divide-line">
                {invoice.payments.map((payment) => (
                  <li key={payment.id} className="flex justify-between gap-4 py-3 first:pt-0">
                    <div className="min-w-0"><Link className="link font-semibold" href={`/app/billing/payments/${payment.id}`}>{payment.number}</Link><p className="text-xs text-muted">{METHOD_LABELS[payment.method]}, {formatDateTime(payment.received_at, clinic.timezone)}</p></div>
                    <div className="text-end tabular-nums"><p className="font-semibold">{formatMoney(payment.amount_minor)}</p>{payment.refunded_minor > 0 ? <p className="text-xs text-muted">{formatMoney(payment.refunded_minor)} refunded</p> : null}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Details">
            <dl className="space-y-3">
              <div><dt className="text-xs text-muted">Issued by</dt><dd className="font-medium">{invoice.issued_by}, {formatDateTime(invoice.issued_at, clinic.timezone)}</dd></div>
              {invoice.discount_minor > 0 ? <div><dt className="text-xs text-muted">Reason for the discount</dt><dd className="font-medium break-words">{invoice.discount_reason}</dd></div> : null}
              {invoice.appointment_id && clinic.permissions.has("appointments.read") ? <div><Link className="link" href={`/app/appointments/${invoice.appointment_id}`}>Open the appointment</Link></div> : null}
            </dl>
          </Card>
        </aside>
      </div>
    </>
  );
}
