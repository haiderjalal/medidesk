import { CalendarCheck, CalendarPlus, History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PortalAppointmentList } from "@/features/portal/components/PortalAppointmentList";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { listMyAppointments } from "@/features/portal/repositories/portal.repository";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Appointments" };

const PAGE_SIZE = 20;

interface PortalAppointmentsPageProps {
  params: Promise<{ accountId: string }>;
  searchParams: SearchParams;
}

export default async function PortalAppointmentsPage({ params, searchParams }: PortalAppointmentsPageProps): Promise<ReactElement> {
  const { id, clinic } = await requirePagePortal((await params).accountId);
  const page = parsePage((await searchParams).page);
  const [upcoming, past] = await Promise.all([listMyAppointments(id, true, { page: 1, pageSize: 50 }), listMyAppointments(id, false, { page, pageSize: PAGE_SIZE })]);
  return (
    <>
      <PageHeader icon={CalendarCheck} title="Appointments" description={clinic.phone ? `To move or cancel one, call the clinic on ${clinic.phone}.` : "To move or cancel one, contact the clinic."} action={<Button asChild><Link href={`/portal/${id}/appointments/book`}><CalendarPlus aria-hidden="true" />Request an appointment</Link></Button>} />
      <Card title="Coming up" icon={CalendarCheck} accent="var(--color-electric)"><PortalAppointmentList appointments={upcoming.items} timezone={clinic.timezone} emptyText="No appointments coming up." /></Card>
      <Card title="Earlier" icon={History} accent="var(--color-lavender)"><PortalAppointmentList appointments={past.items} timezone={clinic.timezone} emptyText="Nothing here." /></Card>
      <Pagination basePath={`/portal/${id}/appointments`} page={page} pageSize={PAGE_SIZE} total={past.total} />
    </>
  );
}
