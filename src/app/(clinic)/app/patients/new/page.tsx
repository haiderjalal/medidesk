import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { getBookingRequest } from "@/features/onlineBooking/repositories/bookingRequest.repository";
import { PatientForm } from "@/features/patients/components/PatientForm";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatPhone } from "@/lib/phone";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Register patient" };

export default async function NewPatientPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, params] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("patients.create")) return <NoAccess />;
  const requestId = firstValue(params.request);
  const request = requestId && clinic.permissions.has("appointments.read") ? await getBookingRequest(clinic.id, requestId) : null;
  return (
    <>
      <PageHeader icon={UserPlus} title="Register patient" description="A name is enough to start. You can add the rest later." back={request ? { href: `/app/booking-requests/${request.id}`, label: "Online request" } : { href: "/app/patients", label: "Patients" }} />
      <Card>
        <PatientForm bookingRequestId={request?.id} values={{ clinicId: clinic.id, fullName: request?.full_name ?? "", gender: "unknown", dateOfBirth: "", dobIsEstimated: false, phone: request ? formatPhone(request.phone_e164) : "", email: "", address: "", city: "", cnic: "", confirmDuplicate: false }} />
      </Card>
    </>
  );
}
