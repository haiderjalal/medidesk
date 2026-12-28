import { ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { getAppointment } from "@/features/appointments/repositories/appointment.repository";
import { InvoiceEditor } from "@/features/billing/components/InvoiceEditor";
import { getEditorChoices } from "@/features/billing/editorChoices";
import { getPatient } from "@/features/patients/repositories/patient.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("invoices.create") || !clinic.permissions.has("patients.read")) return <NoAccess />;
  const appointmentId = firstValue(query.appointment);
  const patientId = firstValue(query.patient);
  const found = appointmentId && clinic.permissions.has("appointments.read") ? await getAppointment(clinic.id, appointmentId) : null;
  const visit = found?.appointment.patients ? { ...found.appointment, patient: found.appointment.patients } : null;
  const [patient, { services, doctors }] = await Promise.all([
    !visit && patientId ? getPatient(clinic.id, patientId) : null,
    getEditorChoices(clinic.id, visit?.doctor_id ?? null),
  ]);
  const chosen = visit?.patient ?? patient;
  const service = services.find(({ id }) => id === visit?.service_id);
  return (
    <>
      <PageHeader
        icon={ReceiptText}
        title="New invoice"
        back={visit ? { href: `/app/appointments/${visit.id}`, label: "Appointment" } : patient ? { href: `/app/patients/${patient.id}/billing`, label: patient.full_name } : { href: "/app/billing/invoices", label: "Invoices" }}
      />
      <InvoiceEditor
        clinicId={clinic.id}
        services={services}
        doctors={doctors}
        draft={{
          id: null,
          revision: 0,
          patient: chosen ? { id: chosen.id, name: chosen.full_name, number: chosen.patient_number } : null,
          appointmentId: visit?.id ?? null,
          doctorId: visit?.doctor_id ?? null,
          items: service ? [{ serviceId: service.id, description: service.name, quantity: 1, unitPriceMinor: service.feeMinor }] : [],
          discountMinor: 0,
          discountReason: "",
          note: "",
        }}
      />
    </>
  );
}
