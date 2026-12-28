import { z } from "zod";

import { needsReference, PAYMENT_METHODS } from "@/features/billing/labels";
import { clinicalText } from "@/lib/clinicalText";

const MAX_LINES = 50;
const MAX_PRICE_MINOR = 100_000_000_000;

const minor = z.number().int().min(0);
const reason = clinicalText(500).refine((value) => value.trim().length >= 5, "Please give a reason of at least 5 characters.");

export const invoiceItemSchema = z.object({
  serviceId: z.uuid().nullable(),
  description: clinicalText(160).refine((value) => value.trim().length >= 2),
  quantity: z.number().int().min(1).max(999),
  unitPriceMinor: minor.max(MAX_PRICE_MINOR),
});
export type InvoiceItem = z.output<typeof invoiceItemSchema>;

export const invoiceReferenceSchema = z.object({ clinicId: z.uuid(), invoiceId: z.uuid() });

export const saveInvoiceSchema = invoiceReferenceSchema.extend({
  /** 0 for an invoice that has not been saved yet. */
  revision: z.number().int().min(0),
  patientId: z.uuid(),
  appointmentId: z.uuid().nullable(),
  doctorId: z.uuid().nullable(),
  items: z.array(invoiceItemSchema).max(MAX_LINES),
  discountMinor: minor,
  discountReason: clinicalText(300),
  note: clinicalText(500),
  issue: z.boolean(),
});
export type SaveInvoiceInput = z.output<typeof saveInvoiceSchema>;

export const voidInvoiceSchema = invoiceReferenceSchema.extend({ reason });
export const searchInvoicesSchema = z.object({ clinicId: z.uuid(), query: z.string().trim().min(1).max(120) });

const moved = {
  clinicId: z.uuid(),
  /** Chosen by the browser, so sending it twice records it once. */
  id: z.uuid(),
  method: z.enum(PAYMENT_METHODS),
  reference: clinicalText(80),
  allocations: z.array(z.object({ invoiceId: z.uuid(), amountMinor: minor.positive() })).min(1).max(MAX_LINES),
};
const hasReference = ({ method, reference }: { method: (typeof PAYMENT_METHODS)[number]; reference: string }) => !needsReference(method) || reference.trim() !== "";
const referenceIssue = { path: ["reference"], message: "Enter the transaction number." };

export const paymentSchema = z.object({ ...moved, patientId: z.uuid() }).refine(hasReference, referenceIssue);
export type PaymentInput = z.output<typeof paymentSchema>;
export const refundSchema = z.object({ ...moved, paymentId: z.uuid(), reason }).refine(hasReference, referenceIssue);
export type RefundInput = z.output<typeof refundSchema>;
