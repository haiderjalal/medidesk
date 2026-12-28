import { describe, expect, it } from "vitest";

import { addUp, checkDiscount, checkLine, toItems, type DraftLine } from "@/features/billing/invoiceDraft";
import { describeInvoice, getBalance } from "@/features/billing/labels";
import { paymentSchema, refundSchema } from "@/features/billing/schemas/billingSchemas";
import { formatMoney } from "@/lib/money";

const ID = "11111111-1111-4111-8111-111111111111";
const line = (next: Partial<DraftLine> = {}): DraftLine => ({ key: "k", serviceId: null, description: "Dressing", quantity: "2", price: "1,250.50", ...next });

describe("an invoice being written", () => {
  it("adds up in whole paisa", () => {
    expect(addUp([line(), line({ quantity: "3", price: "0.10" })])).toBe(250_130);
    expect(toItems([line()])).toEqual([{ serviceId: null, description: "Dressing", quantity: 2, unitPriceMinor: 125_050 }]);
  });

  it("points at what is wrong with a line", () => {
    expect(checkLine(line())).toEqual({});
    expect(Object.keys(checkLine(line({ description: " ", quantity: "0", price: "-5" })))).toEqual(["description", "quantity", "price"]);
    expect(toItems([line(), line({ quantity: "1.5" })])).toBeNull();
  });

  it("checks the discount", () => {
    expect(checkDiscount("", "", 100)).toEqual({ amountMinor: 0 });
    expect(checkDiscount("5", "Staff family", 500)).toEqual({ amountMinor: 500 });
    expect(checkDiscount("5", "", 500).reasonError).toBeTruthy();
    expect(checkDiscount("6", "Staff family", 500)).toMatchObject({ amountMinor: null });
    expect(checkDiscount("lots", "", 500)).toMatchObject({ amountMinor: null });
  });
});

it("names the state of an invoice from its amounts", () => {
  const label = (status: "draft" | "issued" | "voided", totalMinor: number, paidMinor: number) => describeInvoice({ status, totalMinor, paidMinor }).label;
  expect([label("draft", 5, 0), label("issued", 5, 0), label("issued", 5, 2), label("issued", 5, 5), label("issued", 0, 0), label("voided", 5, 0)]).toEqual(["Draft", "Unpaid", "Partly paid", "Paid", "Paid", "Cancelled"]);
  expect(getBalance({ status: "voided", totalMinor: 5, paidMinor: 0 })).toBe(0);
});

it("shows negative amounts", () => expect(formatMoney(-150_050)).toBe("-Rs 1,500.50"));

it("refuses payments and refunds that make no sense", () => {
  const payment = { clinicId: ID, id: ID, patientId: ID, method: "cash", reference: "", allocations: [{ invoiceId: ID, amountMinor: 100 }] };
  expect(paymentSchema.safeParse(payment).success).toBe(true);
  expect(paymentSchema.safeParse({ ...payment, method: "jazzcash", reference: " " }).success).toBe(false);
  for (const amountMinor of [0, -1, 1.5]) expect(paymentSchema.safeParse({ ...payment, allocations: [{ invoiceId: ID, amountMinor }] }).success).toBe(false);
  expect(paymentSchema.safeParse({ ...payment, allocations: [] }).success).toBe(false);
  expect(refundSchema.safeParse({ ...payment, paymentId: ID, reason: "no" }).success).toBe(false);
});
