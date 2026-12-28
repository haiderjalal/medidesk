"use client";

import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { setMedicineActiveAction, setPrescriptionSetActiveAction } from "@/features/prescriptions/actions/prescription.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

interface ListEntryToggleProps {
  clinicId: string;
  id: string;
  name: string;
  kind: "medicine" | "set";
  isActive: boolean;
}

export function ListEntryToggle({ clinicId, id, name, kind, isActive }: ListEntryToggleProps): ReactElement {
  const { run, isPending, error } = useActionRunner();
  const setActive = kind === "medicine" ? setMedicineActiveAction : setPrescriptionSetActiveAction;
  const label = isActive ? "Remove from list" : "Put back";
  return (
    <div className="text-end">
      <Button variant="ghost" aria-label={`${label}: ${name}`} disabled={isPending} onClick={() => run(() => setActive({ clinicId, id, active: !isActive }))}>{label}</Button>
      {error ? <p role="alert" className="text-danger-text">{error}</p> : null}
    </div>
  );
}
