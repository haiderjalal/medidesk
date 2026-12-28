import type { PrescriptionItem } from "@/features/prescriptions/schemas/prescriptionSchemas";

export interface ItemDraft extends PrescriptionItem {
  key: string;
}

export interface PrescriptionDraft {
  advice: string;
  items: ItemDraft[];
}

export const EMPTY_ITEM: PrescriptionItem = { medicine: "", strength: "", dose: "", frequency: "", duration: "", quantity: "", instructions: "" };

export const toItemDrafts = (items: PrescriptionItem[]): ItemDraft[] => items.map((item) => ({ ...item, key: crypto.randomUUID() }));

const toItem = ({ medicine, strength, dose, frequency, duration, quantity, instructions }: ItemDraft): PrescriptionItem => ({ medicine, strength, dose, frequency, duration, quantity, instructions });

const isNamed = ({ medicine }: PrescriptionItem) => medicine.trim().length >= 2;

/** Something was typed for a medicine that has no name, so it cannot be saved. */
export function isMissingName(item: ItemDraft): boolean {
  return !isNamed(item) && Object.values(toItem(item)).some((text) => text.trim() !== "");
}

/** Leaves out rows without a medicine, so an empty one never blocks saving the rest. */
export function toItems(drafts: ItemDraft[]): PrescriptionItem[] {
  return drafts.filter(isNamed).map(toItem);
}

export function isComplete(drafts: ItemDraft[]): boolean {
  const items = toItems(drafts);
  return items.length > 0 && !drafts.some(isMissingName) && items.every(({ dose, frequency }) => dose.trim() && frequency.trim());
}

export const describeMedicine = ({ name, strength }: { name: string; strength: string }): string => [name, strength].filter(Boolean).join(" ");
