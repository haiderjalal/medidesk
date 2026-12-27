import { Armchair, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { AutoRefresh } from "@/features/appointments/components/AutoRefresh";
import { QueueActions } from "@/features/appointments/components/QueueActions";
import { WalkInForm } from "@/features/appointments/components/WalkInForm";
import { listQueue, type QueueEntry } from "@/features/appointments/repositories/appointment.repository";
import { QUEUE_BADGES } from "@/features/appointments/status";
import { listClinicPeople } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatTime } from "@/lib/dates/calendar";
import { getToday } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Waiting room" };

const ORDER = { in_progress: 0, called: 1, waiting: 2, completed: 3, left: 3 } as const;

/** With the doctor first, then called, then urgent, then by token. */
const compareEntries = (a: QueueEntry, b: QueueEntry) =>
  ORDER[a.status] - ORDER[b.status] || Number(b.is_urgent) - Number(a.is_urgent) || a.token_number - b.token_number;

export default async function WaitingRoomPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("appointments.read")) return <NoAccess />;
  const [queue, people] = await Promise.all([listQueue(clinic.id, getToday(clinic.timezone)), listClinicPeople(clinic.id)]);
  const canManage = clinic.permissions.has("queue.manage");
  const doctors = people.filter((person) => person.is_active_doctor || queue.some((entry) => entry.doctor_id === person.user_id));
  const describe = (entry: QueueEntry) => [
    entry.appointments ? `Appointment ${formatTime(entry.appointments.starts_at, clinic.timezone)}` : "Walk-in",
    `here since ${formatTime(entry.created_at, clinic.timezone)}`,
  ].join(", ");
  return (
    <>
      <AutoRefresh />
      <PageHeader icon={Armchair} title="Waiting room" description="Today's queue. Updates by itself every 20 seconds." />
      {canManage && clinic.permissions.has("patients.read") && people.some((person) => person.is_active_doctor) ? (
        <Card title="Add a walk-in" description="For anyone without an appointment. Check in booked patients from their appointment." icon={UserPlus} accent="var(--color-teal)">
          <Disclosure label="Give a token"><WalkInForm clinicId={clinic.id} doctors={people.filter((person) => person.is_active_doctor).map((person) => ({ id: person.user_id, name: person.full_name }))} /></Disclosure>
        </Card>
      ) : null}
      {doctors.length === 0 ? <p className="rounded-2xl border border-line bg-surface px-4 py-10 text-center text-muted">No doctors have a profile yet.</p> : null}
      <div className="grid items-start gap-6 *:min-w-0 xl:grid-cols-2">
        {doctors.map((doctor) => {
          const entries = queue.filter((entry) => entry.doctor_id === doctor.user_id).sort(compareEntries);
          const open = entries.filter(({ status }) => ORDER[status] < 3);
          const closed = entries.filter(({ status }) => ORDER[status] === 3);
          return (
            <Card key={doctor.user_id} title={doctor.full_name} description={`${open.filter(({ status }) => status !== "in_progress").length} waiting, ${closed.filter(({ status }) => status === "completed").length} seen`} icon={Armchair}>
              {open.length === 0 ? <p className="text-muted">Nobody is waiting.</p> : (
                <ol className="divide-y divide-line">
                  {open.map((entry) => {
                    const name = entry.patients?.full_name ?? "Patient";
                    return (
                      <li key={entry.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-background font-heading text-xl font-extrabold text-primary tabular-nums"><span className="sr-only">Token </span>{entry.token_number}</span>
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="font-semibold break-words">{entry.patients ? <Link className="link" href={entry.appointment_id ? `/app/appointments/${entry.appointment_id}` : `/app/patients/${entry.patients.id}`}>{name}</Link> : name}</p>
                          <p className="text-xs text-muted">{describe(entry)}</p>
                          <p className="mt-1 flex flex-wrap gap-1.5"><StatusBadge {...QUEUE_BADGES[entry.status]} />{entry.is_urgent ? <StatusBadge tone="danger" label="Urgent" /> : null}</p>
                        </div>
                        {canManage ? <QueueActions clinicId={clinic.id} entryId={entry.id} status={entry.status} name={name} hasAppointment={entry.appointment_id !== null} /> : null}
                      </li>
                    );
                  })}
                </ol>
              )}
              {closed.length > 0 ? (
                <Disclosure label={`Finished (${closed.length})`}>
                  <ul className="divide-y divide-line">
                    {closed.map((entry) => <li key={entry.id} className="flex items-center justify-between gap-3 py-2"><span>{entry.token_number}. {entry.patients?.full_name ?? "Patient"}</span><StatusBadge {...QUEUE_BADGES[entry.status]} /></li>)}
                  </ul>
                </Disclosure>
              ) : null}
            </Card>
          );
        })}
      </div>
    </>
  );
}
