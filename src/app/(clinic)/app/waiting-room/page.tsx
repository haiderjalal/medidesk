import { Armchair, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { AutoRefresh } from "@/features/appointments/components/AutoRefresh";
import { DoctorQueue, type QueueItem } from "@/features/appointments/components/DoctorQueue";
import { WalkInForm } from "@/features/appointments/components/WalkInForm";
import { listQueue, type QueueEntry } from "@/features/appointments/repositories/appointment.repository";
import { listClinicPeople } from "@/features/staff/repositories/people.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { formatTime } from "@/lib/dates/calendar";
import { getToday } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Waiting room" };

export default async function WaitingRoomPage(): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  if (!clinic.permissions.has("appointments.read")) return <NoAccess />;
  const [queue, people] = await Promise.all([listQueue(clinic.id, getToday(clinic.timezone)), listClinicPeople(clinic.id)]);
  const canManage = clinic.permissions.has("queue.manage");
  const doctors = people.filter((person) => person.is_active_doctor || queue.some((entry) => entry.doctor_id === person.user_id));
  const toItem = (entry: QueueEntry): QueueItem => ({
    id: entry.id,
    token: entry.token_number,
    isUrgent: entry.is_urgent,
    status: entry.status,
    name: entry.patients?.full_name ?? "Patient",
    detail: `${entry.appointments ? `Appointment ${formatTime(entry.appointments.starts_at, clinic.timezone)}` : "Walk-in"}, here since ${formatTime(entry.created_at, clinic.timezone)}`,
    href: entry.patients ? (entry.appointment_id ? `/app/appointments/${entry.appointment_id}` : `/app/patients/${entry.patients.id}`) : null,
    patientId: entry.patients?.id ?? null,
    appointmentId: entry.appointment_id,
  });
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
        {doctors.map(({ user_id, full_name }) => (
          <DoctorQueue key={user_id} clinicId={clinic.id} doctorName={full_name} canManage={canManage} canConsult={clinic.isDoctor && user_id === user.id && clinic.permissions.has("consultations.create")} items={queue.filter((entry) => entry.doctor_id === user_id).map(toItem)} />
        ))}
      </div>
    </>
  );
}
