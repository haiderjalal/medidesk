"use client";

import { Trash2 } from "lucide-react";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { describeMedicine, isMissingName, type ItemDraft } from "@/features/prescriptions/items";
import type { Medicine } from "@/features/prescriptions/repositories/medicine.repository";
import { ITEM_LIMITS, type PrescriptionItem } from "@/features/prescriptions/schemas/prescriptionSchemas";

interface ItemFieldsProps {
  item: ItemDraft;
  position: number;
  /** Set once signing was tried, so a new row does not start with errors. */
  showMissing: boolean;
  medicines: Medicine[];
  medicineListId: string;
  frequencyListId: string;
  onChange: (change: Partial<PrescriptionItem>) => void;
  onRemove: () => void;
}

export function ItemFields({ item, position, showMissing, medicines, medicineListId, frequencyListId, onChange, onRemove }: ItemFieldsProps): ReactElement {
  const field = (name: keyof PrescriptionItem) => ({
    dir: "auto" as const,
    autoComplete: "off",
    maxLength: ITEM_LIMITS[name],
    value: item[name],
    onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
  });
  /** Choosing from the clinic's list fills in the strength too. */
  const setMedicine = (text: string) => {
    const chosen = medicines.find((medicine) => medicine.strength && describeMedicine(medicine) === text);
    onChange(chosen ? { medicine: chosen.name, strength: chosen.strength } : { medicine: text });
  };
  const missing = (text: string, message: string) => (showMissing && !text.trim() ? message : undefined);
  return (
    <li className="rounded-xl border border-line p-4">
      <fieldset>
        <legend className="sr-only">Medicine {position}</legend>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p aria-hidden="true" className="font-bold">{position}.</p>
          <Button variant="ghost" aria-label={`Remove medicine ${position}`} onClick={onRemove}><Trash2 aria-hidden="true" /></Button>
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-6">
          <div className="sm:col-span-4"><TextField label="Medicine" list={medicineListId} error={isMissingName(item) ? "Please name the medicine." : missing(item.medicine, "Please name the medicine.")} {...field("medicine")} onChange={(event) => setMedicine(event.target.value)} /></div>
          <div className="sm:col-span-2"><TextField label="Strength" placeholder="500 mg" {...field("strength")} /></div>
          <div className="sm:col-span-2"><TextField label="Dose" placeholder="1 tablet" error={missing(item.dose, "Please enter the dose.")} {...field("dose")} /></div>
          <div className="sm:col-span-4"><TextField label="How often" list={frequencyListId} error={missing(item.frequency, "Please enter how often.")} {...field("frequency")} /></div>
          <div className="sm:col-span-2"><TextField label="For how long" placeholder="5 days" {...field("duration")} /></div>
          <div className="sm:col-span-4"><TextField label="Quantity" placeholder="15 tablets" {...field("quantity")} /></div>
          <div className="sm:col-span-6"><TextField label="Instructions" placeholder="After meals" {...field("instructions")} /></div>
        </div>
      </fieldset>
    </li>
  );
}
