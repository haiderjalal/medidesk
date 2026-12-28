import type { Tone } from "@/components/shared/StatusBadge";

export const PAYMENT_METHODS = ["cash", "card", "bank_transfer", "jazzcash", "easypaisa", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash", card: "Card", bank_transfer: "Bank transfer", jazzcash: "JazzCash", easypaisa: "Easypaisa", other: "Other",
};

/** Mobile wallets are recorded by hand, so their transaction number is the only proof. */
export function needsReference(method: PaymentMethod): boolean {
  return method === "jazzcash" || method === "easypaisa";
}

export type InvoiceStatus = "draft" | "issued" | "voided";

export interface InvoiceAmounts {
  status: InvoiceStatus;
  totalMinor: number;
  paidMinor: number;
}

export function getBalance({ status, totalMinor, paidMinor }: InvoiceAmounts): number {
  return status === "issued" ? totalMinor - paidMinor : 0;
}

export function describeInvoice(amounts: InvoiceAmounts): { tone: Tone; label: string } {
  if (amounts.status === "draft") return { tone: "neutral", label: "Draft" };
  if (amounts.status === "voided") return { tone: "danger", label: "Cancelled" };
  if (getBalance(amounts) <= 0) return { tone: "success", label: "Paid" };
  return { tone: "warning", label: amounts.paidMinor > 0 ? "Partly paid" : "Unpaid" };
}
