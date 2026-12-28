"use server";

import { revalidatePath } from "next/cache";

import {
  discardInvoice, listInvoices, recordPayment, recordRefund, saveInvoice, voidInvoice, type InvoiceSummary,
} from "@/features/billing/repositories/billing.repository";
import { invoiceReferenceSchema, paymentSchema, refundSchema, saveInvoiceSchema, searchInvoicesSchema, voidInvoiceSchema } from "@/features/billing/schemas/billingSchemas";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import type { PageOf } from "@/lib/paging";
import { enforceUserLimit } from "@/lib/security/userLimits";
import type { ActionResult } from "@/types/action";

const SEARCH_RESULTS = 20;

const refreshClinic = () => revalidatePath("/app", "layout");

/** An action rather than a page address, so patients' names stay out of links and browser history. */
export async function searchInvoicesAction(input: unknown): Promise<ActionResult<PageOf<InvoiceSummary>>> {
  return runAction("search_invoices", searchInvoicesSchema, input, async ({ clinicId, query }) => {
    const { userId } = await requirePermission(clinicId, "invoices.read");
    await enforceUserLimit("search_patients", userId);
    return listInvoices(clinicId, { query }, { page: 1, pageSize: SEARCH_RESULTS });
  });
}

export async function saveInvoiceAction(input: unknown): Promise<ActionResult> {
  return runAction("save_invoice", saveInvoiceSchema, input, async (data) => {
    await requirePermission(data.clinicId, "invoices.create");
    await saveInvoice(data);
    refreshClinic();
    return undefined;
  });
}

export async function discardInvoiceAction(input: unknown): Promise<ActionResult> {
  return runAction("discard_invoice", invoiceReferenceSchema, input, async ({ clinicId, invoiceId }) => {
    await requirePermission(clinicId, "invoices.create");
    await discardInvoice(clinicId, invoiceId);
    refreshClinic();
    return undefined;
  });
}

export async function voidInvoiceAction(input: unknown): Promise<ActionResult> {
  return runAction("void_invoice", voidInvoiceSchema, input, async ({ clinicId, invoiceId, reason }) => {
    await requirePermission(clinicId, "invoices.create");
    await voidInvoice(clinicId, invoiceId, reason);
    refreshClinic();
    return undefined;
  });
}

export async function recordPaymentAction(input: unknown): Promise<ActionResult> {
  return runAction("record_payment", paymentSchema, input, async (data) => {
    await requirePermission(data.clinicId, "payments.record");
    await recordPayment(data);
    refreshClinic();
    return undefined;
  });
}

export async function recordRefundAction(input: unknown): Promise<ActionResult> {
  return runAction("record_refund", refundSchema, input, async (data) => {
    await requirePermission(data.clinicId, "refunds.approve");
    await recordRefund(data);
    refreshClinic();
    return undefined;
  });
}
