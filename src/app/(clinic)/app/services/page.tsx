import { HandCoins, Plus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { ServiceForm } from "@/features/services/components/ServiceForm";
import { listServices } from "@/features/services/repositories/service.repository";
import { listClinicPeople } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatMoney, toMoneyInput } from "@/lib/money";

export const metadata: Metadata = { title: "Services" };

export default async function ServicesPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  const [services, people] = await Promise.all([listServices(clinic.id), listClinicPeople(clinic.id)]);
  const canManage = clinic.permissions.has("services.manage");
  const doctors = people.filter((person) => person.is_active_doctor).map((person) => ({ id: person.user_id, name: person.full_name }));
  const names = new Map(doctors.map(({ id, name }) => [id, name]));
  return (
    <>
      <PageHeader icon={HandCoins} title="Services" description="What patients can book, how long it takes and what it costs." />
      {services.length === 0 ? <StateMessage icon={HandCoins} title="No services yet">{canManage ? "Add your first one below. Consultation is a good start." : "Ask your clinic owner to add them."}</StateMessage> : null}
      {services.map((service) => {
        const offeredBy = service.doctorIds.map((id) => names.get(id)).filter(Boolean).join(", ");
        return (
          <Card key={service.id} icon={HandCoins} accent={service.active ? "var(--color-teal)" : "var(--color-control)"} title={service.name} description={`${service.durationMinutes} minutes, ${formatMoney(service.feeMinor)}`} action={<StatusBadge tone={service.active ? "success" : "neutral"} label={service.active ? "Offered" : "Not offered"} />}>
            <p className={offeredBy ? undefined : "text-warning-text"}>{offeredBy || "No doctor offers this yet, so it cannot be booked."}</p>
            {canManage ? (
              <Disclosure label={`Edit ${service.name}`}>
                <ServiceForm doctors={doctors} values={{ clinicId: clinic.id, serviceId: service.id, name: service.name, durationMinutes: String(service.durationMinutes), fee: toMoneyInput(service.feeMinor), active: service.active, doctorIds: service.doctorIds.filter((id) => names.has(id)) }} />
              </Disclosure>
            ) : null}
          </Card>
        );
      })}
      {canManage ? (
        <Card icon={Plus} accent="var(--color-electric)" title="Add a service">
          <ServiceForm doctors={doctors} values={{ clinicId: clinic.id, serviceId: null, name: "", durationMinutes: "20", fee: "", active: true, doctorIds: doctors.map(({ id }) => id) }} />
        </Card>
      ) : null}
    </>
  );
}
