"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { TextField } from "@/components/ui/field";
import { recordRefundAction } from "@/features/billing/actions/billing.actions";
import { MoneyForm } from "@/features/billing/components/MoneyForm";
import type { PaymentMethod } from "@/features/billing/labels";
import { useMoneyEntry, type MoneyLimit } from "@/features/billing/useMoneyEntry";
import { useActionRunner } from "@/hooks/useActionRunner";
import { formatMoney } from "@/lib/money";

interface RefundFormProps {
  clinicId: string;
  paymentId: string;
  method: PaymentMethod;
  invoices: MoneyLimit[];
}

export function RefundForm({ clinicId, paymentId, method: paidWith, invoices }: RefundFormProps): ReactElement {
  const entry = useMoneyEntry(invoices, paidWith);
  const [reason, setReason] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const { run, isPending, error } = useActionRunner();
  const { id, method, reference, allocations } = entry;
  const submit = () => run(async () => {
    const result = await recordRefundAction({ clinicId, paymentId, id, method, reference, reason, allocations });
    setIsAsking(false);
    return result;
  });
  return (
    <MoneyForm entry={{ ...entry, isReady: entry.isReady && reason.trim().length >= 5 }} amountLabel="Amount given back (Rs)" limitLabel="Can be refunded" submitLabel="Refund" isPending={isPending} error={error} onSubmit={() => setIsAsking(true)}>
      <TextField label="Reason" hint="At least 5 characters." autoComplete="off" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
      <ConfirmationDialog
        open={isAsking}
        onOpenChange={setIsAsking}
        title={`Record a refund of ${formatMoney(entry.totalMinor)}?`}
        description="MediDesk only records it: you give the money back yourself. The invoice becomes unpaid by this amount. This cannot be undone."
        confirmLabel="Record refund"
        dismissLabel="Go back"
        isPending={isPending}
        onConfirm={submit}
      />
    </MoneyForm>
  );
}
