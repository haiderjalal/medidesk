import { Banknote, Plus, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { Pagination } from "@/components/shared/Pagination";
import { NoAccess } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InvoiceList } from "@/features/billing/components/InvoiceList";
import { getPatientBalance, listInvoices } from "@/features/billing/repositories/billing.repository";
import { getPatientWith } from "@/features/patients/repositories/patient.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatMoney } from "@/lib/money";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Patient billing" };

const PAGE_SIZE = 20;

interface PatientBillingPageProps {
  params: Promise<{ patientId: string }>;
  searchParams: SearchParams;
}

export default async function PatientBillingPage({ params, searchParams }: PatientBillingPageProps): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read") || !clinic.permissions.has("invoices.read")) return <NoAccess />;
  const { patientId } = await params;
  const page = parsePage((await searchParams).page);
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([listInvoices(clinic.id, { patientId }, { page, pageSize: PAGE_SIZE }), getPatientBalance(clinic.id, patientId)]));
  if (!found) notFound();
  const { patient, records: [{ items, total }, balance] } = found;
  return (
    <div className="space-y-6">
      <Card title="Left to pay" icon={Banknote} accent="var(--color-amber)">
        <p className="font-heading text-3xl font-extrabold tabular-nums">{formatMoney(balance)}</p>
        <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
          {balance > 0 && clinic.permissions.has("payments.record") ? <Button asChild><Link href={`/app/billing/payments/new?patient=${patient.id}`}><Banknote aria-hidden="true" />Take a payment</Link></Button> : null}
          {clinic.permissions.has("invoices.create") ? <Button asChild variant="outline"><Link href={`/app/billing/invoices/new?patient=${patient.id}`}><Plus aria-hidden="true" />New invoice</Link></Button> : null}
        </div>
      </Card>
      <Card title="Invoices" icon={ReceiptText} accent="var(--color-lavender)">
        {items.length === 0 ? <p className="text-muted">None yet.</p> : <InvoiceList invoices={items} timezone={clinic.timezone} />}
      </Card>
      <Pagination basePath={`/app/patients/${patient.id}/billing`} page={page} pageSize={PAGE_SIZE} total={total} />
    </div>
  );
}
