import type { InvoiceItem } from "@/features/billing/schemas/billingSchemas";
import { parseMoney } from "@/lib/money";

const MAX_QUANTITY = 999;

/** A line as typed. */
export interface DraftLine {
  key: string;
  serviceId: string | null;
  description: string;
  quantity: string;
  price: string;
}

export type LineErrors = Partial<Record<"description" | "quantity" | "price", string>>;

function parseQuantity(text: string): number | null {
  const quantity = /^[0-9]{1,3}$/.test(text.trim()) ? Number(text) : 0;
  return quantity >= 1 && quantity <= MAX_QUANTITY ? quantity : null;
}

export function checkLine(line: DraftLine): LineErrors {
  return {
    ...(line.description.trim().length < 2 ? { description: "Say what this is for." } : {}),
    ...(parseQuantity(line.quantity) === null ? { quantity: `Enter 1 to ${MAX_QUANTITY}.` } : {}),
    ...(parseMoney(line.price) === null ? { price: "Enter an amount, for example 500." } : {}),
  };
}

/** Null when any line still has a mistake. */
export function toItems(lines: DraftLine[]): InvoiceItem[] | null {
  const items: InvoiceItem[] = [];
  for (const line of lines) {
    const quantity = parseQuantity(line.quantity);
    const unitPriceMinor = parseMoney(line.price);
    if (quantity === null || unitPriceMinor === null || line.description.trim().length < 2) return null;
    items.push({ serviceId: line.serviceId, description: line.description.trim(), quantity, unitPriceMinor });
  }
  return items;
}

/** What the lines come to so far. The database works it out again when saving. */
export function addUp(lines: DraftLine[]): number {
  return lines.reduce((sum, line) => sum + (parseQuantity(line.quantity) ?? 0) * (parseMoney(line.price) ?? 0), 0);
}

export function checkDiscount(discount: string, reason: string, subtotalMinor: number): { amountMinor: number | null; amountError?: string; reasonError?: string } {
  const amountMinor = discount.trim() === "" ? 0 : parseMoney(discount);
  if (amountMinor === null) return { amountMinor, amountError: "Enter an amount, for example 500." };
  if (amountMinor > subtotalMinor) return { amountMinor: null, amountError: "The discount is more than the invoice." };
  return { amountMinor, ...(amountMinor > 0 && reason.trim().length < 5 ? { reasonError: "Say why, in at least 5 characters." } : {}) };
}
