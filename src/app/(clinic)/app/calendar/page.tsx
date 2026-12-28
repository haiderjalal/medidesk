import { ArrowLeft, ArrowRight, CalendarDays, CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";
import { MonthGrid } from "@/features/appointments/components/MonthGrid";
import { TimeGrid, type GridColumn } from "@/features/appointments/components/TimeGrid";
import { listAppointments } from "@/features/appointments/repositories/appointment.repository";
import { getPeopleNames, listClinicPeople } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { addDays, addMonths, formatDay, getLocalParts, isCalendarDay, listDays, startOfDay, startOfWeek } from "@/lib/dates/calendar";
import { getToday } from "@/lib/dates/format";
import { groupBy } from "@/lib/groupBy";
import { firstValue, type SearchParams } from "@/lib/searchParams";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendar" };

const VIEWS = [["day", "Day"], ["week", "Week"], ["month", "Month"]] as const;
type View = (typeof VIEWS)[number][0];
const DOCTOR_ACCENTS = ["#2878C7", "#16A085", "#9277E8", "#F07878", "#F0A33A", "#4F9CF9"];

/** The days shown, and where the arrows lead. */
function getPeriod(view: View, date: string): { days: string[]; previous: string; next: string; title: string } {
  if (view === "day") return { days: [date], previous: addDays(date, -1), next: addDays(date, 1), title: formatDay(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) };
  if (view === "week") {
    const days = listDays(startOfWeek(date), 7);
    return { days, previous: addDays(date, -7), next: addDays(date, 7), title: `${formatDay(days[0]!, { day: "numeric", month: "short" })} to ${formatDay(days[6]!, { day: "numeric", month: "short", year: "numeric" })}` };
  }
  const first = addMonths(date, 0);
  const next = addMonths(date, 1);
  const start = startOfWeek(first);
  const weeks = Math.ceil((Date.parse(next) - Date.parse(start)) / (7 * 86_400_000));
  return { days: listDays(start, weeks * 7), previous: addMonths(date, -1), next, title: formatDay(first, { month: "long", year: "numeric" }) };
}

export default async function CalendarPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("appointments.read")) return <NoAccess />;
  const params = await searchParams;
  const today = getToday(clinic.timezone);
  const requestedDate = firstValue(params.date);
  const requestedView = firstValue(params.view);
  const date = isCalendarDay(requestedDate) ? requestedDate : today;
  const view = VIEWS.find(([key]) => key === requestedView)?.[0] ?? "day";
  const { days, previous, next, title } = getPeriod(view, date);
  const loadAppointments = (forDoctor?: string) =>
    listAppointments(clinic.id, { from: startOfDay(days[0]!, clinic.timezone), to: startOfDay(addDays(days.at(-1)!, 1), clinic.timezone), doctorId: forDoctor });
  const requestedDoctor = z.uuid().safeParse(firstValue(params.doctor)).data;
  const [people, names, requestedAppointments] = await Promise.all([listClinicPeople(clinic.id), getPeopleNames(clinic.id), loadAppointments(requestedDoctor)]);
  const doctors = people.filter((person) => person.is_active_doctor);
  const doctorId = doctors.find(({ user_id }) => user_id === requestedDoctor)?.user_id;
  // An address can name someone who is no longer a doctor here. Then the whole clinic is shown.
  const appointments = doctorId === requestedDoctor ? requestedAppointments : await loadAppointments();

  const hrefFor = (change: { view?: View; date?: string; doctor?: string | null }) => {
    const doctor = change.doctor === undefined ? doctorId : change.doctor;
    return `/app/calendar?${new URLSearchParams({ view: change.view ?? view, date: change.date ?? date, ...(doctor ? { doctor } : {}) })}`;
  };
  const byDay = groupBy(appointments, ({ starts_at }) => getLocalParts(starts_at, clinic.timezone).day);
  // Includes doctors who have left but still have appointments in this period.
  const shownDoctorIds = doctorId ? [doctorId] : [...new Set([...doctors.map(({ user_id }) => user_id), ...appointments.map(({ doctor_id }) => doctor_id)])];
  const accents = new Map([...doctors.map(({ user_id }) => user_id), ...shownDoctorIds].filter((id, index, all) => all.indexOf(id) === index).map((id, index) => [id, DOCTOR_ACCENTS[index % DOCTOR_ACCENTS.length]!]));
  const columns: GridColumn[] = view === "week"
    ? days.map((day) => ({ key: day, label: formatDay(day), isToday: day === today, appointments: byDay.get(day) ?? [] }))
    : shownDoctorIds.map((id) => ({ key: id, label: names.get(id) ?? "Former doctor", appointments: appointments.filter(({ doctor_id }) => doctor_id === id) }));
  const pill = (isActive: boolean) => cn("inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 font-semibold hover:border-secondary", isActive && "border-transparent bg-brand text-white");

  return (
    <>
      <PageHeader icon={CalendarDays} title="Calendar" description={title} action={clinic.permissions.has("appointments.create") ? <Button asChild><Link href={`/app/appointments/new?date=${date}`}><CalendarPlus aria-hidden="true" />Book appointment</Link></Button> : null} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Dates" className="flex gap-2">
          <Button asChild variant="outline"><Link href={hrefFor({ date: previous })} aria-label={`Previous ${view}`}><ArrowLeft aria-hidden="true" /></Link></Button>
          <Button asChild variant="outline"><Link href={hrefFor({ date: today })}>Today</Link></Button>
          <Button asChild variant="outline"><Link href={hrefFor({ date: next })} aria-label={`Next ${view}`}><ArrowRight aria-hidden="true" /></Link></Button>
        </nav>
        <nav aria-label="View" className="flex flex-wrap gap-2">
          {VIEWS.map(([key, label]) => <Link key={key} href={hrefFor({ view: key })} aria-current={key === view ? "page" : undefined} className={pill(key === view)}>{label}</Link>)}
          <Link href={`/app/appointments?date=${date}`} className={pill(false)}>List</Link>
        </nav>
      </div>
      {doctors.length > 1 ? (
        <nav aria-label="Doctor" className="flex flex-wrap gap-2">
          <Link href={hrefFor({ doctor: null })} aria-current={doctorId ? undefined : "page"} className={pill(!doctorId)}>All doctors</Link>
          {doctors.map(({ user_id, full_name }) => (
            <Link key={user_id} href={hrefFor({ doctor: user_id })} aria-current={doctorId === user_id ? "page" : undefined} className={pill(doctorId === user_id)}>
              <span aria-hidden="true" className="size-2.5 rounded-full ring-1 ring-white" style={{ backgroundColor: accents.get(user_id) }} />{full_name}
            </Link>
          ))}
        </nav>
      ) : null}
      {view === "month" ? (
        <MonthGrid days={days} month={date.slice(0, 7)} today={today} timezone={clinic.timezone} appointments={byDay} accents={accents} getDayHref={(day) => hrefFor({ view: "day", date: day })} />
      ) : columns.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface px-4 py-10 text-center text-muted">Nothing booked, and no doctors have a profile yet.</p>
      ) : (
        <TimeGrid columns={columns} timezone={clinic.timezone} accents={accents} names={names} />
      )}
      <p className="text-xs text-muted">Cancelled appointments and no-shows are only in the list.</p>
    </>
  );
}
