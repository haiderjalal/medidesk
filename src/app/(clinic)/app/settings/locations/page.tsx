import { MapPin, Plus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { LocationForm } from "@/features/clinics/components/LocationForm";
import { listLocations } from "@/features/clinics/repositories/setup.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Locations" };

export default async function LocationsPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  const locations = await listLocations(clinic.id);
  const canManage = clinic.permissions.has("clinic.settings.manage");
  return (
    <>
      <PageHeader icon={MapPin} title="Locations" description="Every branch where your clinic sees patients." />
      {locations.length === 0 ? <StateMessage icon={MapPin} title="No locations yet" /> : null}
      {locations.map((location) => (
        <Card key={location.id} icon={MapPin} accent={location.active ? "var(--color-coral)" : "var(--color-control)"} title={location.name} description={[location.address, location.phone].filter(Boolean).join(", ") || undefined} action={<StatusBadge tone={location.active ? "success" : "neutral"} label={location.active ? "In use" : "Closed"} />}>
          {canManage ? (
            <Disclosure label={`Edit ${location.name}`}>
              <LocationForm values={{ clinicId: clinic.id, locationId: location.id, name: location.name, address: location.address ?? "", phone: location.phone ?? "", active: location.active }} />
            </Disclosure>
          ) : null}
        </Card>
      ))}
      {canManage ? (
        <Card id="add" icon={Plus} accent="var(--color-teal)" title="Add a location">
          <LocationForm values={{ clinicId: clinic.id, locationId: null, name: "", address: "", phone: "", active: true }} />
        </Card>
      ) : null}
    </>
  );
}
