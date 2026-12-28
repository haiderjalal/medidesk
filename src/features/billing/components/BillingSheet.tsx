import type { ReactElement, ReactNode } from "react";

import type { BillingParties } from "@/features/billing/repositories/billing.repository";
import { cn } from "@/lib/utils";

interface BillingSheetProps {
  title: string;
  number: string;
  date: string;
  parties: BillingParties;
  isCancelled?: boolean;
  children: ReactNode;
}

/** The printed page for invoices and receipts. The clinic and patient are as they were on that day. */
export function BillingSheet({ title, number, date, parties: { clinic, patient }, isCancelled = false, children }: BillingSheetProps): ReactElement {
  return (
    <article aria-label={`${title} ${number}`} className="relative isolate overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-10 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
      {isCancelled ? <p aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center font-heading text-5xl font-extrabold text-danger/25 -rotate-24 sm:text-8xl print:fixed">CANCELLED</p> : null}
      <header className="flex flex-wrap justify-between gap-x-10 gap-y-4 border-b-2 border-primary pb-5">
        <div className="min-w-0">
          <p className="text-xl font-extrabold break-words">{clinic.name}</p>
          {[clinic.address, clinic.phone].filter(Boolean).map((line) => <p key={line} className="break-words">{line}</p>)}
        </div>
        <div className="sm:text-end">
          <h2 className="text-xl font-extrabold text-primary">{title}</h2>
          <p className="font-semibold">{number}</p>
          <p>{date}</p>
        </div>
      </header>
      <div className="border-b border-line py-4"><p dir="auto" className="text-base font-bold break-words">{patient.name}</p><p>{patient.number}</p></div>
      {children}
    </article>
  );
}

export function SheetTotals({ rows }: { rows: [label: string, amount: string, isStrong?: boolean][] }): ReactElement {
  return (
    <dl className="ms-auto mt-5 w-full max-w-xs space-y-1.5 break-inside-avoid tabular-nums">
      {rows.map(([label, amount, isStrong]) => <div key={label} className={cn("flex justify-between gap-6", isStrong && "border-t border-line pt-1.5 text-base font-bold")}><dt>{label}</dt><dd>{amount}</dd></div>)}
    </dl>
  );
}
