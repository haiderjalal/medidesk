import { ArrowLeft, ArrowRight, CalendarCheck, CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppointmentRow } from "@/features/appointments/components/AppointmentRow";
import { listAppointments } from "@/features/appointments/repositories/appointment.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { addDays, formatDay, isCalendarDay, startOfDay } from "@/lib/dates/calendar";
import { getToday } from "@/lib/dates/format";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Appointments" };

export default async function AppointmentsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("appointments.read")) return <NoAccess />;
  const requested = firstValue((await searchParams).date);
  const today = getToday(clinic.timezone);
  const day = isCalendarDay(requested) ? requested : today;
  const [appointments, names] = await Promise.all([
    listAppointments(clinic.id, { from: startOfDay(day, clinic.timezone), to: startOfDay(addDays(day, 1), clinic.timezone) }),
    getPeopleNames(clinic.id),
  ]);
  const hrefFor = (date: string) => `/app/appointments?date=${date}`;
  return (
    <>
      <PageHeader
        icon={CalendarCheck}
        title="Appointments"
        description={formatDay(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        action={clinic.permissions.has("appointments.create") ? <Button asChild><Link href={`/app/appointments/new?date=${day}`}><CalendarPlus aria-hidden="true" />Book appointment</Link></Button> : null}
      />
      <nav aria-label="Day" className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href={hrefFor(addDays(day, -1))}><ArrowLeft aria-hidden="true" />Day before</Link></Button>
        {day === today ? null : <Button asChild variant="outline"><Link href="/app/appointments">Today</Link></Button>}
        <Button asChild variant="outline"><Link href={hrefFor(addDays(day, 1))}>Day after<ArrowRight aria-hidden="true" /></Link></Button>
        <Button asChild variant="ghost"><Link href={`/app/calendar?view=week&date=${day}`}>See the week</Link></Button>
      </nav>
      <Card>
        {appointments.length === 0 ? <p className="py-10 text-center text-muted">Nothing booked on this day.</p> : (
          <ul className="divide-y divide-line">
            {appointments.map((appointment) => <li key={appointment.id}><AppointmentRow appointment={appointment} doctorName={names.get(appointment.doctor_id) ?? "Former doctor"} timezone={clinic.timezone} /></li>)}
          </ul>
        )}
      </Card>
    </>
  );
}
