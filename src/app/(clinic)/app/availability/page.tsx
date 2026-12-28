import { CalendarOff, Clock, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/layout/PageHeader";
import { StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { ExceptionForm } from "@/features/availability/components/ExceptionForm";
import { RemoveExceptionButton } from "@/features/availability/components/RemoveExceptionButton";
import { WeeklyHoursForm } from "@/features/availability/components/WeeklyHoursForm";
import { listDoctorHours, listExceptions, type AvailabilityException } from "@/features/availability/repositories/availability.repository";
import { listLocations } from "@/features/clinics/repositories/setup.repository";
import { listClinicPeople } from "@/features/staff/repositories/people.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";
import { firstValue, type SearchParams } from "@/lib/searchParams";
import { startEarly } from "@/lib/startEarly";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Working hours" };

const KINDS = { leave: "Leave", extra_hours: "Extra hours", holiday: "Clinic holiday" } as const;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function describePeriod({ starts_at, ends_at }: AvailabilityException, timezone: string): string {
  const start = getLocalParts(starts_at, timezone);
  // The end is exclusive: midnight belongs to the day before.
  const end = getLocalParts(new Date(Date.parse(ends_at) - 60_000).toISOString(), timezone);
  const isWholeDays = start.minutes === 0 && end.minutes === 1439;
  const [first, last] = [formatDay(start.day), formatDay(end.day)];
  if (isWholeDays) return first === last ? first : `${first} to ${last}`;
  return `${first}, ${formatTime(starts_at, timezone)} to ${first === last ? "" : `${last}, `}${formatTime(ends_at, timezone)}`;
}

export default async function AvailabilityPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  const requested = firstValue((await searchParams).doctor);
  const loadSchedule = (doctorId: string) => Promise.all([listDoctorHours(clinic.id, doctorId), listExceptions(clinic.id, doctorId)]);
  // Usually the right doctor, so their schedule need not wait for the list of doctors.
  const likelyDoctorId = z.uuid().safeParse(requested).data ?? user.id;
  const likelySchedule = startEarly(loadSchedule(likelyDoctorId));
  const [people, locations] = await Promise.all([listClinicPeople(clinic.id), listLocations(clinic.id)]);
  const doctors = people.filter((person) => person.is_active_doctor);
  const doctor = doctors.find(({ user_id }) => user_id === requested) ?? doctors.find(({ user_id }) => user_id === user.id) ?? doctors[0];
  const header = <PageHeader icon={Clock} title="Working hours" description="When each doctor sees patients. Bookings follow these hours." />;
  if (!doctor) {
    return <>{header}<StateMessage icon={Clock} title="No doctors yet">Add a doctor profile to someone under Staff, then set their hours here.</StateMessage></>;
  }
  const [hours, exceptions] = await (doctor.user_id === likelyDoctorId ? likelySchedule : loadSchedule(doctor.user_id));
  const canManageAll = clinic.permissions.has("availability.manage");
  const canEdit = canManageAll || (doctor.user_id === user.id && clinic.permissions.has("availability.manage_own"));
  return (
    <>
      {header}
      {doctors.length > 1 ? (
        <nav aria-label="Doctors" className="flex flex-wrap gap-2">
          {doctors.map(({ user_id, full_name }) => (
            <Link key={user_id} href={`/app/availability?doctor=${user_id}`} aria-current={user_id === doctor.user_id ? "page" : undefined} className={cn("inline-flex min-h-11 items-center rounded-xl border border-line bg-surface px-4 font-semibold hover:border-secondary", user_id === doctor.user_id && "border-transparent bg-brand text-white")}>{full_name}</Link>
          ))}
        </nav>
      ) : null}
      <Card title={`${doctor.full_name}: usual week`} icon={Clock} accent="var(--color-teal)">
        {canEdit ? (
          <WeeklyHoursForm key={doctor.user_id} clinicId={clinic.id} doctorId={doctor.user_id} hours={hours} locations={locations.filter(({ active }) => active).map(({ id, name }) => ({ id, name }))} />
        ) : hours.length === 0 ? <p className="text-muted">No hours set.</p> : (
          <ul className="divide-y divide-line">
            {hours.map((row) => <li key={`${row.weekday}-${row.start}`} className="flex justify-between gap-4 py-2.5"><span className="font-medium">{WEEKDAYS[row.weekday]}</span><span className="tabular-nums">{row.start} to {row.end === "00:00" ? "midnight" : row.end}</span></li>)}
          </ul>
        )}
      </Card>
      <Card title="Leave, holidays and extra hours" description="Now and in the future." icon={CalendarOff} accent="var(--color-amber)">
        {exceptions.length === 0 ? <p className="text-muted">Nothing planned.</p> : (
          <ul className="divide-y divide-line">
            {exceptions.map((exception) => (
              <li key={exception.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-medium">{describePeriod(exception, clinic.timezone)}<StatusBadge tone={exception.kind === "extra_hours" ? "success" : "warning"} label={KINDS[exception.kind]} /></p>
                  {exception.note ? <p className="text-muted">{exception.note}</p> : null}
                </div>
                {(exception.doctor_id ? canEdit : canManageAll) ? <RemoveExceptionButton clinicId={clinic.id} exceptionId={exception.id} label={`${KINDS[exception.kind]}, ${describePeriod(exception, clinic.timezone)}`} /> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {canEdit ? <Card title="Add leave, a holiday or extra hours" icon={Plus} accent="var(--color-electric)"><ExceptionForm key={doctor.user_id} clinicId={clinic.id} doctorId={doctor.user_id} canCloseClinic={canManageAll} /></Card> : null}
    </>
  );
}
