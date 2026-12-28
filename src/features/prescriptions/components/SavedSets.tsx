"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { SelectField, TextField } from "@/components/ui/field";
import { saveSetAction } from "@/features/prescriptions/actions/prescription.actions";
import type { PrescriptionSet } from "@/features/prescriptions/repositories/medicine.repository";
import type { PrescriptionItem } from "@/features/prescriptions/schemas/prescriptionSchemas";
import { useActionRunner } from "@/hooks/useActionRunner";

interface SavedSetsProps {
  clinicId: string;
  sets: PrescriptionSet[];
  /** What a new set would hold. */
  items: PrescriptionItem[];
  onUse: (items: PrescriptionItem[]) => void;
}

/** Medicines the clinic often prescribes together. */
export function SavedSets({ clinicId, sets, items, onUse }: SavedSetsProps): ReactElement {
  const [chosenId, setChosenId] = useState("");
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState<string | null>(null);
  const { run, isPending, error } = useActionRunner();
  const chosen = sets.find(({ id }) => id === chosenId);
  const use = () => {
    if (!chosen) return;
    onUse(chosen.items);
    setChosenId("");
  };
  const save = () => {
    setSavedName(null);
    run(() => saveSetAction({ clinicId, name, items }), () => { setSavedName(name); setName(""); });
  };
  return (
    <div className="space-y-3">
      {sets.length > 0 ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-48">
            <SelectField label="Add a saved set" value={chosenId} onChange={(event) => setChosenId(event.target.value)}>
              <option value="">Choose a set</option>
              {sets.map((set) => <option key={set.id} value={set.id}>{set.name}</option>)}
            </SelectField>
          </div>
          <Button variant="outline" disabled={!chosen} onClick={use}>Add</Button>
        </div>
      ) : null}
      {items.length > 0 ? (
        <Disclosure label="Save these medicines as a set">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 basis-48"><TextField label="Name of the set" autoComplete="off" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></div>
            <Button variant="outline" disabled={isPending || name.trim().length < 2} onClick={save}>{isPending ? "Saving…" : "Save set"}</Button>
          </div>
          <p className="mt-1.5 text-xs text-muted">Everyone who prescribes in this clinic can use it. Do not put a patient&apos;s name in it.</p>
        </Disclosure>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {savedName ? <Notice tone="success">“{savedName}” is saved.</Notice> : null}
    </div>
  );
}
