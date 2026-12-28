import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StateMessage } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { OnlineBookingForm } from "@/features/onlineBooking/components/OnlineBookingForm";
import { listMyBookingOptions } from "@/features/onlineBooking/repositories/bookingRequest.repository";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { getToday } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Request an appointment" };

export default async function PortalBookPage({ params }: { params: Promise<{ accountId: string }> }): Promise<ReactElement> {
  const { id, clinic, patient } = await requirePagePortal((await params).accountId);
  const doctors = await listMyBookingOptions(id);
  return (
    <>
      <PageHeader icon={CalendarPlus} title="Request an appointment" description={`For ${patient.full_name}`} back={{ href: `/portal/${id}/appointments`, label: "Appointments" }} />
      {doctors.length === 0
        ? <StateMessage icon={CalendarPlus} title="Online booking is not available">Please {clinic.phone ? `call the clinic on ${clinic.phone}` : "contact the clinic"}.</StateMessage>
        : <Card><OnlineBookingForm bookedBy={{ accountId: id }} doctors={doctors} timezone={clinic.timezone} today={getToday(clinic.timezone)} /></Card>}
    </>
  );
}
