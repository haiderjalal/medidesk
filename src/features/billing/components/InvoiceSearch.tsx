"use client";

import { Search } from "lucide-react";
import { useState, type FormEvent, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { searchInvoicesAction } from "@/features/billing/actions/billing.actions";
import { InvoiceList } from "@/features/billing/components/InvoiceList";
import type { InvoiceSummary } from "@/features/billing/repositories/billing.repository";
import type { PageOf } from "@/lib/paging";
import { useActionRunner } from "@/hooks/useActionRunner";

export function InvoiceSearch({ clinicId, timezone }: { clinicId: string; timezone: string }): ReactElement {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PageOf<InvoiceSummary> | null>(null);
  const { run, isPending, error } = useActionRunner();
  const search = (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return setFound(null);
    run(async () => {
      const result = await searchInvoicesAction({ clinicId, query });
      if (result.success) setFound(result.data);
      return result;
    });
  };
  return (
    <Card>
      <form role="search" onSubmit={search} className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-60"><TextField label="Find an invoice" type="search" autoComplete="off" maxLength={120} placeholder="Patient name, patient number or invoice number" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <Button type="submit" variant="outline" disabled={isPending}><Search aria-hidden="true" />{isPending ? "Searching…" : "Search"}</Button>
      </form>
      <div className="mt-4 empty:hidden" aria-live="polite">
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {found && !error ? (found.items.length === 0 ? <p className="text-muted">No invoice matches.</p> : (
          <>
            <InvoiceList invoices={found.items} timezone={timezone} showPatient />
            {found.total > found.items.length ? <p className="mt-2 text-xs text-muted">Showing the latest {found.items.length} of {found.total}. Type more to narrow it down.</p> : null}
          </>
        )) : null}
      </div>
    </Card>
  );
}
