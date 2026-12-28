"use client";

import { Armchair } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { updateQueueEntryAction } from "@/features/appointments/actions/appointment.actions";
import { QueueActions } from "@/features/appointments/components/QueueActions";
import { compareQueuePlaces, isStillHere } from "@/features/appointments/queueOrder";
import { QUEUE_BADGES, type QueueStatus } from "@/features/appointments/status";
import { StartConsultationButton } from "@/features/consultations/components/StartConsultationButton";

export interface QueueItem {
  id: string;
  token: number;
  isUrgent: boolean;
  status: QueueStatus;
  name: string;
  detail: string;
  href: string | null;
  /** Null when the reader may not see patients. */
  patientId: string | null;
  appointmentId: string | null;
  /** Shown before the server has confirmed it. */
  isSaving?: boolean;
}

interface DoctorQueueProps {
  clinicId: string;
  doctorName: string;
  items: QueueItem[];
  canManage: boolean;
  /** Only in the doctor's own queue. */
  canConsult?: boolean;
}

/** Shows a step at once and puts the patient back if the server refuses it. */
export function DoctorQueue({ clinicId, doctorName, items, canManage, canConsult }: DoctorQueueProps): ReactElement {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shown, showStep] = useOptimistic(items, (current, step: { id: string; status: QueueStatus }) =>
    current.map((item) => (item.id === step.id ? { ...item, status: step.status, isSaving: true } : item)));

  const change = (item: QueueItem, status: QueueStatus) => {
    setError(null);
    startTransition(async () => {
      showStep({ id: item.id, status });
      const result = await updateQueueEntryAction({ clinicId, entryId: item.id, status }).catch(() => null);
      // A saved step already comes back with the new list.
      if (result?.success) return;
      // In one transition, so that the message, the undo and the newest list appear together.
      startTransition(() => {
        setError(`${item.name} was not updated. ${result?.message ?? "Could not reach the server. Check your connection and try again."}`);
        router.refresh();
      });
    });
  };

  const sorted = shown.toSorted(compareQueuePlaces);
  const open = sorted.filter(isStillHere);
  const closed = sorted.filter((item) => !isStillHere(item));
  return (
    <Card title={doctorName} description={`${open.filter(({ status }) => status !== "in_progress").length} waiting, ${closed.filter(({ status }) => status === "completed").length} seen`} icon={Armchair}>
      {error ? <div className="mb-3"><Notice tone="danger">{error}</Notice></div> : null}
      {open.length === 0 ? <p className="text-muted">Nobody is waiting.</p> : (
        <ol className="divide-y divide-line">
          {open.map((item) => (
            <li key={item.id} aria-busy={item.isSaving} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-background font-heading text-xl font-extrabold text-primary tabular-nums"><span className="sr-only">Token </span>{item.token}</span>
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-semibold break-words">{item.href ? <Link className="link" href={item.href}>{item.name}</Link> : item.name}</p>
                <p className="text-xs text-muted">{item.detail}</p>
                <p className="mt-1 flex flex-wrap gap-1.5"><StatusBadge {...QUEUE_BADGES[item.status]} />{item.isUrgent ? <StatusBadge tone="danger" label="Urgent" /> : null}</p>
              </div>
              {canConsult && item.patientId ? <StartConsultationButton clinicId={clinicId} patientId={item.patientId} appointmentId={item.appointmentId ?? undefined} patientName={item.name} /> : null}
              {canManage ? <QueueActions status={item.status} name={item.name} hasAppointment={item.appointmentId !== null} isSaving={item.isSaving ?? false} onChange={(status) => change(item, status)} /> : null}
            </li>
          ))}
        </ol>
      )}
      {closed.length > 0 ? (
        <Disclosure label={`Finished (${closed.length})`}>
          <ul className="divide-y divide-line">
            {closed.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-2"><span>{item.token}. {item.name}</span><StatusBadge {...QUEUE_BADGES[item.status]} /></li>)}
          </ul>
        </Disclosure>
      ) : null}
    </Card>
  );
}
