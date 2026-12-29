"use client";

import Link from "next/link";
import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { METHOD_LABELS } from "@/features/billing/labels";
import { voidPaymentAction } from "@/features/subscriptions/actions/subscription.actions";
import type { SubscriptionPayment } from "@/features/subscriptions/repositories/subscription.repository";
import { useActionRunner } from "@/hooks/useActionRunner";
import { formatDate } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

export function PaymentRows({ payments, showClinic }: { payments: SubscriptionPayment[]; showClinic: boolean }): ReactElement {
  const [voiding, setVoiding] = useState<SubscriptionPayment | null>(null);
  const [reason, setReason] = useState("");
  const { run, isPending, error } = useActionRunner();
  const close = () => { setVoiding(null); setReason(""); };
  if (payments.length === 0) return <p className="text-muted">No payments recorded.</p>;
  return (
    <div className="space-y-3">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <ul className="divide-y divide-line">
        {payments.map((payment) => (
          <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-semibold"><span className="tabular-nums">{formatMoney(payment.amount_minor)}</span>{showClinic ? <Link className="link" href={`/platform/clinics/${payment.clinic_id}`}>{payment.clinic}</Link> : null}{payment.void_reason ? <StatusBadge tone="danger" label="Cancelled" /> : null}</p>
              <p className="text-xs break-words text-muted">{[payment.plan, METHOD_LABELS[payment.method], payment.reference, `recorded ${formatDate(payment.created_at, DEFAULT_TIMEZONE)} by ${payment.recorded_by}`, `until ${formatDate(payment.paid_until, DEFAULT_TIMEZONE)}`].filter(Boolean).join(", ")}</p>
              {payment.void_reason ? <p className="text-xs break-words text-muted">Reason: {payment.void_reason}</p> : null}
            </div>
            {payment.void_reason ? null : <Button variant="ghost" onClick={() => setVoiding(payment)}>Cancel<span className="sr-only"> payment of {formatMoney(payment.amount_minor)}, {payment.clinic}</span></Button>}
          </li>
        ))}
      </ul>
      <ConfirmationDialog
        open={voiding !== null}
        onOpenChange={close}
        title="Cancel this payment?"
        description="Use this if it was recorded by mistake. It stays in the list. The clinic's end date does not change, so correct that separately if you need to."
        confirmLabel="Cancel payment"
        dismissLabel="Go back"
        isPending={isPending}
        isBlocked={reason.trim().length < 5}
        onConfirm={() => { if (voiding) run(async () => { const result = await voidPaymentAction({ paymentId: voiding.id, reason }); close(); return result; }); }}
      >
        <TextField label="Reason" autoComplete="off" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
      </ConfirmationDialog>
    </div>
  );
}
