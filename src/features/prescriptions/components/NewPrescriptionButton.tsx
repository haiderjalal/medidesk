"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { createPrescriptionAction } from "@/features/prescriptions/actions/prescription.actions";

export function NewPrescriptionButton({ clinicId, consultationId }: { clinicId: string; consultationId: string }): ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const create = () => startTransition(async () => {
    const result = await createPrescriptionAction({ clinicId, consultationId }).catch(() => null);
    if (result?.success) router.push(`/app/prescriptions/${result.data.id}`);
    else setError(result?.message ?? "Could not reach the server. Check your connection and try again.");
  });
  return (
    <div className="space-y-2">
      <Button variant="outline" disabled={isPending} onClick={create}>{isPending ? "Opening…" : "Write one"}</Button>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}
