"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { recordPaymentAction } from "@/features/billing/actions/billing.actions";
import { MoneyForm } from "@/features/billing/components/MoneyForm";
import { useMoneyEntry, type MoneyLimit } from "@/features/billing/useMoneyEntry";
import { useActionRunner } from "@/hooks/useActionRunner";

/** One payment for one or more of a patient's invoices. Opens the receipt when it is recorded. */
export function PaymentForm({ clinicId, patientId, invoices }: { clinicId: string; patientId: string; invoices: MoneyLimit[] }): ReactElement {
  const router = useRouter();
  const entry = useMoneyEntry(invoices);
  const { run, isPending, error } = useActionRunner();
  const { id, method, reference, allocations } = entry;
  const submit = () => run(() => recordPaymentAction({ clinicId, patientId, id, method, reference, allocations }), () => router.push(`/app/billing/payments/${id}`));
  return <MoneyForm entry={entry} amountLabel="Amount received (Rs)" limitLabel="Left to pay" submitLabel="Record payment of" isPending={isPending} error={error} onSubmit={submit} />;
}
