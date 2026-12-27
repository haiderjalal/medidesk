import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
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
      <PageHeader title="Locations" />
      {locations.length === 0 ? <StateMessage title="No locations yet" /> : null}
      {locations.map((location) => (
        <Card key={location.id} title={location.name} description={[location.address, location.phone].filter(Boolean).join(", ") || undefined}>
          <StatusBadge tone={location.active ? "success" : "neutral"} label={location.active ? "In use" : "Closed"} />
          {canManage ? (
            <details className="mt-3">
              <summary className="cursor-pointer text-primary">Edit {location.name}</summary>
              <div className="mt-4">
                <LocationForm values={{ clinicId: clinic.id, locationId: location.id, name: location.name, address: location.address ?? "", phone: location.phone ?? "", active: location.active }} />
              </div>
            </details>
          ) : null}
        </Card>
      ))}
      {canManage ? (
        <Card title="Add a location">
          <LocationForm values={{ clinicId: clinic.id, locationId: null, name: "", address: "", phone: "", active: true }} />
        </Card>
      ) : null}
    </>
  );
}
