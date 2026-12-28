"use client";

import type { ReactElement, ReactNode } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { METHOD_LABELS, needsReference, PAYMENT_METHODS, type PaymentMethod } from "@/features/billing/labels";
import type { MoneyEntry } from "@/features/billing/useMoneyEntry";
import { formatMoney } from "@/lib/money";

interface MoneyFormProps {
  entry: MoneyEntry;
  amountLabel: string;
  limitLabel: string;
  submitLabel: string;
  isPending: boolean;
  error: string | null;
  onSubmit: () => void;
  /** Anything else to fill in. */
  children?: ReactNode;
}

/** Shared by payments and refunds: how much for each invoice, and how the money moved. */
export function MoneyForm({ entry, amountLabel, limitLabel, submitLabel, isPending, error, onSubmit, children }: MoneyFormProps): ReactElement {
  return (
    <div className="space-y-4">
      <ul className="space-y-4">
        {entry.rows.map((row) => (
          <li key={row.id}>
            <TextField
              label={entry.rows.length > 1 ? `${row.number}: ${amountLabel}` : amountLabel}
              hint={`${limitLabel}: ${formatMoney(row.limitMinor)}`}
              inputMode="decimal"
              autoComplete="off"
              maxLength={14}
              value={row.text}
              error={row.error}
              onChange={(event) => entry.setAmount(row.id, event.target.value)}
            />
          </li>
        ))}
      </ul>
      <div className="space-y-4">
        <SelectField label="Method" value={entry.method} onChange={(event) => entry.setMethod(event.target.value as PaymentMethod)}>
          {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{METHOD_LABELS[method]}</option>)}
        </SelectField>
        {entry.method === "cash" ? null : (
          <TextField
            label={needsReference(entry.method) ? "Transaction number" : "Reference (optional)"}
            hint={needsReference(entry.method) ? `MediDesk does not check this with ${METHOD_LABELS[entry.method]}. Look for the money in your own account first.` : undefined}
            autoComplete="off"
            maxLength={80}
            value={entry.reference}
            onChange={(event) => entry.setReference(event.target.value)}
          />
        )}
      </div>
      {children}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button disabled={isPending || !entry.isReady} onClick={onSubmit}>{isPending ? "Saving…" : `${submitLabel} ${formatMoney(entry.totalMinor)}`}</Button>
    </div>
  );
}
