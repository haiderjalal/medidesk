"use client";

import { ClipboardPen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { startConsultationAction } from "@/features/consultations/actions/consultation.actions";

interface StartConsultationButtonProps {
  clinicId: string;
  patientId: string;
  appointmentId?: string;
  /** Named when several patients are on screen. */
  patientName?: string;
}

/** Opens the consultation for this visit, starting one if there is none yet. */
export function StartConsultationButton({ clinicId, patientId, appointmentId, patientName }: StartConsultationButtonProps): ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const start = () => startTransition(async () => {
    const result = await startConsultationAction({ clinicId, patientId, appointmentId: appointmentId ?? null }).catch(() => null);
    if (result?.success) router.push(`/app/consultations/${result.data.id}`);
    else setError(result?.message ?? "Could not reach the server. Check your connection and try again.");
  });
  return (
    <div className="space-y-2">
      <Button variant={patientName ? "outline" : "primary"} disabled={isPending} onClick={start} aria-label={patientName ? `Consultation: ${patientName}` : undefined}><ClipboardPen aria-hidden="true" />{isPending ? "Opening…" : "Consultation"}</Button>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}
