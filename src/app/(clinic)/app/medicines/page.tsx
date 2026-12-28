import { Layers, Pill, Plus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { describeMedicine } from "@/features/prescriptions/items";
import { ListEntryToggle } from "@/features/prescriptions/components/ListEntryToggle";
import { MedicineForm } from "@/features/prescriptions/components/MedicineForm";
import { listMedicines, listPrescriptionSets } from "@/features/prescriptions/repositories/medicine.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Medicines" };

const PAGE_SIZE = 50;

export default async function MedicinesPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("prescriptions.read")) return <NoAccess />;
  const page = parsePage((await searchParams).page);
  const [{ items, total }, sets] = await Promise.all([listMedicines(clinic.id, { page, pageSize: PAGE_SIZE }), listPrescriptionSets(clinic.id)]);
  const canManage = clinic.permissions.has("prescriptions.create");
  return (
    <>
      <PageHeader icon={Pill} title="Medicines" description="Suggested while a doctor writes a prescription. Any other medicine can still be typed." />
      {canManage ? <Card title="Add a medicine" icon={Plus} accent="var(--color-electric)"><MedicineForm clinicId={clinic.id} /></Card> : null}
      <Card title="Clinic's list" icon={Pill} accent="var(--color-teal)">
        {items.length === 0 ? <p className="text-muted">{total > 0 ? "Nothing on this page." : "Empty so far. MediDesk does not come with a medicine list, so add the ones you use most."}</p> : (
          <ul className="divide-y divide-line">
            {items.map((medicine) => (
              <li key={medicine.id} className="flex items-center justify-between gap-3 py-1.5">
                <p className={`min-w-0 break-words ${medicine.active ? "font-medium" : "text-muted"}`}>{describeMedicine(medicine)}{medicine.active ? "" : " (removed)"}</p>
                {canManage ? <ListEntryToggle clinicId={clinic.id} id={medicine.id} name={describeMedicine(medicine)} kind="medicine" isActive={medicine.active} /> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Pagination basePath="/app/medicines" page={page} pageSize={PAGE_SIZE} total={total} />
      <Card title="Saved sets" description="Save one while writing a prescription." icon={Layers} accent="var(--color-lavender)">
        {sets.length === 0 ? <p className="text-muted">None yet.</p> : (
          <ul className="divide-y divide-line">
            {sets.map((set) => (
              <li key={set.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0"><p className="font-medium break-words">{set.name}</p><p className="break-words text-muted">{set.items.map(({ medicine, strength }) => describeMedicine({ name: medicine, strength })).join(", ")}</p></div>
                {canManage ? <ListEntryToggle clinicId={clinic.id} id={set.id} name={set.name} kind="set" isActive /> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
