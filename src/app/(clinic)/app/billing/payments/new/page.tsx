import { Banknote } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { PaymentForm } from "@/features/billing/components/PaymentForm";
import { getBalance } from "@/features/billing/labels";
import { listInvoices } from "@/features/billing/repositories/billing.repository";
import { getPatientWith } from "@/features/patients/repositories/patient.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Take a payment" };

/** As many invoices as one payment may settle. */
const MAX_INVOICES = 50;

export default async function NewPaymentPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("payments.record") || !clinic.permissions.has("invoices.read") || !clinic.permissions.has("patients.read")) return <NoAccess />;
  const patientId = firstValue(query.patient) ?? "";
  const found = await getPatientWith(clinic.id, patientId, () => listInvoices(clinic.id, { state: "unpaid", patientId }, { page: 1, pageSize: MAX_INVOICES }));
  if (!found) notFound();
  const { patient, records: { items } } = found;
  return (
    <>
      <PageHeader icon={Banknote} title="Take a payment" description={`${patient.full_name}, ${patient.patient_number}`} back={{ href: `/app/patients/${patient.id}/billing`, label: "Patient's billing" }} />
      {items.length === 0 ? <StateMessage icon={Banknote} title="This patient owes nothing" /> : (
        <Card title="Unpaid invoices" description={items.length > 1 ? "Leave an amount empty to skip that invoice." : undefined} className="max-w-2xl">
          <PaymentForm clinicId={clinic.id} patientId={patient.id} invoices={items.map((invoice) => ({ id: invoice.id, number: invoice.number ?? "", limitMinor: getBalance(invoice) }))} />
        </Card>
      )}
    </>
  );
}
