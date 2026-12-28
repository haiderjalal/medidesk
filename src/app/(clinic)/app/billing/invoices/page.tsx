import { Plus, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InvoiceList } from "@/features/billing/components/InvoiceList";
import { InvoiceSearch } from "@/features/billing/components/InvoiceSearch";
import { INVOICE_STATES, listInvoices, type InvoiceState } from "@/features/billing/repositories/billing.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { firstValue, parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Invoices" };

const PAGE_SIZE = 20;
const BASE = "/app/billing/invoices";
const LABELS: Record<InvoiceState, string> = { all: "All", unpaid: "Unpaid", paid: "Paid", draft: "Drafts", voided: "Cancelled" };

export default async function InvoicesPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("invoices.read")) return <NoAccess />;
  const page = parsePage(query.page);
  const show = INVOICE_STATES.find((state) => state === firstValue(query.show)) ?? "all";
  const { items, total } = await listInvoices(clinic.id, { state: show }, { page, pageSize: PAGE_SIZE });
  return (
    <>
      <PageHeader
        icon={ReceiptText}
        title="Invoices"
        description="What your patients were charged, and what is still owed."
        action={clinic.permissions.has("invoices.create") && clinic.permissions.has("patients.read") ? <Button asChild><Link href={`${BASE}/new`}><Plus aria-hidden="true" />New invoice</Link></Button> : null}
      />
      <InvoiceSearch clinicId={clinic.id} timezone={clinic.timezone} />
      <nav aria-label="Show" className="flex flex-wrap gap-2">
        {INVOICE_STATES.map((state) => <Button key={state} asChild variant={show === state ? "primary" : "outline"}><Link href={`${BASE}?show=${state}`} aria-current={show === state ? "page" : undefined}>{LABELS[state]}</Link></Button>)}
      </nav>
      {items.length === 0 ? <StateMessage icon={ReceiptText} title="No invoices here" /> : <Card><InvoiceList invoices={items} timezone={clinic.timezone} showPatient /></Card>}
      <Pagination basePath={BASE} params={{ show }} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
