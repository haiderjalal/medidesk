import "server-only";

import { z } from "zod";

import { PAYMENT_METHODS, type InvoiceAmounts } from "@/features/billing/labels";
import type { InvoiceItem, PaymentInput, RefundInput, SaveInvoiceInput } from "@/features/billing/schemas/billingSchemas";
import { fromDatabaseError } from "@/lib/errors";
import type { PageOf, PageRequest } from "@/lib/paging";
import { createUserClient } from "@/lib/supabase/server";

const money = z.number().int();
const method = z.enum(PAYMENT_METHODS);
const status = z.enum(["draft", "issued", "voided"]);
const partiesSchema = z.object({
  clinic: z.object({ name: z.string(), phone: z.string(), address: z.string() }),
  patient: z.object({ name: z.string(), number: z.string() }),
});
export type BillingParties = z.infer<typeof partiesSchema>;

const invoiceRowSchema = z.object({
  id: z.uuid(), number: z.string().nullable(), status, patient_id: z.uuid(), patient_name: z.string(), patient_number: z.string(),
  total_minor: money, paid_minor: money, created_at: z.string(), issued_at: z.string().nullable(), total: z.number(),
});
export interface InvoiceSummary extends InvoiceAmounts {
  id: string;
  number: string | null;
  patientName: string;
  patientNumber: string;
  /** When it was issued, or started if it is still a draft. */
  date: string;
}

const invoiceSchema = z.object({
  id: z.uuid(), patient_id: z.uuid(), appointment_id: z.uuid().nullable(), doctor_id: z.uuid().nullable(), doctor_name: z.string().nullable(),
  patient: partiesSchema.shape.patient,
  status, number: z.string().nullable(), revision: z.number(), note: z.string(),
  subtotal_minor: money, discount_minor: money, discount_reason: z.string(), tax_minor: money, total_minor: money, paid_minor: money,
  issued: partiesSchema.nullable(), issued_at: z.string().nullable(), issued_by: z.string().nullable(),
  voided_at: z.string().nullable(), voided_by: z.string().nullable(), void_reason: z.string().nullable(),
  items: z.array(z.object({ service_id: z.uuid().nullable(), description: z.string(), quantity: z.number(), unit_price_minor: money })
    .transform((item): InvoiceItem => ({ serviceId: item.service_id, description: item.description, quantity: item.quantity, unitPriceMinor: item.unit_price_minor }))),
  payments: z.array(z.object({ id: z.uuid(), number: z.string(), method, received_at: z.string(), amount_minor: money, refunded_minor: money })),
});
export type Invoice = z.infer<typeof invoiceSchema>;

const paymentSchema = z.object({
  id: z.uuid(), patient_id: z.uuid(), number: z.string(), amount_minor: money, method, reference: z.string(), issued: partiesSchema,
  received_at: z.string(), received_by: z.string(),
  invoices: z.array(z.object({ id: z.uuid(), number: z.string(), amount_minor: money, refundable_minor: money })),
  refunds: z.array(z.object({ id: z.uuid(), number: z.string(), amount_minor: money, method, reference: z.string(), reason: z.string(), refunded_at: z.string(), refunded_by: z.string() })),
});
export type Payment = z.infer<typeof paymentSchema>;

const movementSchema = z.object({
  id: z.uuid(), payment_id: z.uuid(), kind: z.enum(["payment", "refund"]), number: z.string(), patient_name: z.string(), patient_number: z.string(),
  method, amount_minor: money, happened_at: z.string(), person_name: z.string(), total: z.number(),
});
export type MoneyMovement = z.infer<typeof movementSchema>;

const collected = z.object({ key: z.string(), received_minor: money, refunded_minor: money });
const reportSchema = z.object({
  received_minor: money, refunded_minor: money, invoice_count: z.number(), invoiced_minor: money, discount_minor: money, outstanding_minor: money,
  by_method: z.array(collected.extend({ key: method })), by_day: z.array(collected), by_person: z.array(collected),
  by_doctor: z.array(z.object({ key: z.string(), invoiced_minor: money, invoice_count: z.number() })),
});
export type CollectionReport = z.infer<typeof reportSchema>;

export const INVOICE_STATES = ["all", "unpaid", "paid", "draft", "voided"] as const;
export type InvoiceState = (typeof INVOICE_STATES)[number];

interface InvoiceFilter {
  state?: InvoiceState;
  query?: string;
  patientId?: string;
  appointmentId?: string;
}

async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await (await createUserClient()).rpc(name, args);
  if (error) throw fromDatabaseError(error);
  return data as unknown;
}

const toWindow = ({ page, pageSize }: PageRequest) => ({ p_limit: pageSize, p_offset: (page - 1) * pageSize });

export async function listInvoices(clinicId: string, filter: InvoiceFilter, request: PageRequest): Promise<PageOf<InvoiceSummary>> {
  const rows = z.array(invoiceRowSchema).parse(await call("list_invoices", {
    p_clinic_id: clinicId, p_state: filter.state ?? "all", p_query: filter.query ?? "", p_patient_id: filter.patientId ?? null, p_appointment_id: filter.appointmentId ?? null, ...toWindow(request),
  }));
  return {
    total: rows[0]?.total ?? 0,
    items: rows.map((row) => ({
      id: row.id, number: row.number, status: row.status, patientName: row.patient_name, patientNumber: row.patient_number,
      totalMinor: row.total_minor, paidMinor: row.paid_minor, date: row.issued_at ?? row.created_at,
    })),
  };
}

export async function openInvoice(clinicId: string, invoiceId: string): Promise<Invoice | null> {
  if (!z.uuid().safeParse(invoiceId).success) return null;
  return invoiceSchema.nullable().parse(await call("open_invoice", { p_clinic_id: clinicId, p_invoice_id: invoiceId }));
}

export async function openPayment(clinicId: string, paymentId: string): Promise<Payment | null> {
  if (!z.uuid().safeParse(paymentId).success) return null;
  return paymentSchema.nullable().parse(await call("open_payment", { p_clinic_id: clinicId, p_payment_id: paymentId }));
}

export async function listMoneyMovements(clinicId: string, request: PageRequest): Promise<PageOf<MoneyMovement>> {
  const items = z.array(movementSchema).parse(await call("list_payments", { p_clinic_id: clinicId, ...toWindow(request) }));
  return { items, total: items[0]?.total ?? 0 };
}

export async function getPatientBalance(clinicId: string, patientId: string): Promise<number> {
  return money.parse(await call("get_patient_balance", { p_clinic_id: clinicId, p_patient_id: patientId }));
}

/** Both days are included, and are days in the clinic's own timezone. */
export async function getCollectionReport(clinicId: string, from: string, to: string): Promise<CollectionReport> {
  return reportSchema.parse(await call("collection_report", { p_clinic_id: clinicId, p_from: from, p_to: to }));
}

export async function saveInvoice(input: SaveInvoiceInput): Promise<void> {
  await call("save_invoice", {
    p_clinic_id: input.clinicId, p_invoice_id: input.invoiceId, p_revision: input.revision, p_patient_id: input.patientId,
    p_appointment_id: input.appointmentId, p_doctor_id: input.doctorId,
    p_items: input.items.map((item) => ({ service_id: item.serviceId, description: item.description, quantity: item.quantity, unit_price_minor: item.unitPriceMinor })),
    p_discount_minor: input.discountMinor, p_discount_reason: input.discountReason, p_note: input.note, p_issue: input.issue,
  });
}

export async function discardInvoice(clinicId: string, invoiceId: string): Promise<void> {
  await call("discard_invoice", { p_clinic_id: clinicId, p_invoice_id: invoiceId });
}

export async function voidInvoice(clinicId: string, invoiceId: string, reason: string): Promise<void> {
  await call("void_invoice", { p_clinic_id: clinicId, p_invoice_id: invoiceId, p_reason: reason });
}

const toAllocations = (allocations: PaymentInput["allocations"]) => allocations.map((item) => ({ invoice_id: item.invoiceId, amount_minor: item.amountMinor }));

export async function recordPayment(input: PaymentInput): Promise<void> {
  await call("record_payment", {
    p_clinic_id: input.clinicId, p_payment_id: input.id, p_patient_id: input.patientId, p_method: input.method, p_reference: input.reference, p_allocations: toAllocations(input.allocations),
  });
}

export async function recordRefund(input: RefundInput): Promise<void> {
  await call("record_refund", {
    p_clinic_id: input.clinicId, p_refund_id: input.id, p_payment_id: input.paymentId, p_method: input.method, p_reference: input.reference, p_reason: input.reason, p_allocations: toAllocations(input.allocations),
  });
}
