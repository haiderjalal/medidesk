// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { InvoiceEditor, type InvoiceDraft } from "@/features/billing/components/InvoiceEditor";
import { InvoiceSheet } from "@/features/billing/components/InvoiceSheet";
import { PaymentForm } from "@/features/billing/components/PaymentForm";
import { ReceiptSheet } from "@/features/billing/components/ReceiptSheet";
import { RefundForm } from "@/features/billing/components/RefundForm";
import type { Invoice, Payment } from "@/features/billing/repositories/billing.repository";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
const actions = vi.hoisted(() => ({ save: vi.fn(), discard: vi.fn(), pay: vi.fn(), refund: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/patients/actions/patient.actions", () => ({ searchPatientsAction: vi.fn() }));
vi.mock("@/features/billing/actions/billing.actions", () => ({ saveInvoiceAction: actions.save, discardInvoiceAction: actions.discard, recordPaymentAction: actions.pay, recordRefundAction: actions.refund }));

const done = { success: true, data: undefined };
const PATIENT = { id: "p", name: "Ayesha Khan", number: "P-000001" };
const PARTIES = { clinic: { name: "City Care", phone: "", address: "Lahore" }, patient: { name: "Ayesha Khan", number: "P-000001" } };
const DRAFT: InvoiceDraft = { id: null, revision: 0, patient: PATIENT, appointmentId: null, doctorId: null, items: [], discountMinor: 0, discountReason: "", note: "" };
const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });

afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  for (const action of Object.values(actions)) action.mockResolvedValue(done);
});

const showEditor = (draft: Partial<InvoiceDraft> = {}) => render(<InvoiceEditor clinicId="c" draft={{ ...DRAFT, ...draft }} services={[{ id: "s", name: "Consultation", feeMinor: 200_000 }]} doctors={[{ id: "d", name: "Dr Sana" }]} />);

it("issues an invoice only after asking, and opens it", async () => {
  const user = userEvent.setup();
  showEditor();
  await user.selectOptions(field("Add a service"), "s");
  expect(field("Price (Rs)").readOnly).toBe(true);
  await user.type(field("Discount (Rs)"), "500");
  await user.click(button("Issue invoice"));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByText("Say why, in at least 5 characters.")).toBeTruthy();
  await user.type(field("Reason for the discount"), "Returning patient");
  await user.click(button("Issue invoice"));
  expect(actions.save).not.toHaveBeenCalled();
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("Rs 1,500");
  await user.click(within(dialog).getByRole("button", { name: "Issue invoice" }));
  await waitFor(() => expect(router.push).toHaveBeenCalledOnce());
  const sent = actions.save.mock.calls[0]![0];
  expect(sent).toMatchObject({ revision: 0, patientId: "p", discountMinor: 50_000, issue: true, items: [{ serviceId: "s", quantity: 1, unitPriceMinor: 200_000 }] });
  expect(router.push).toHaveBeenCalledWith(`/app/billing/invoices/${sent.invoiceId}`);
});

it("keeps the same invoice when saving is tried again after a lost answer", async () => {
  const user = userEvent.setup();
  actions.save.mockRejectedValueOnce(new Error("offline"));
  showEditor();
  await user.selectOptions(field("Add a service"), "s");
  await user.click(button("Save as draft"));
  await screen.findByText(/Could not reach the server/);
  await user.click(button("Save as draft"));
  await waitFor(() => expect(actions.save).toHaveBeenCalledTimes(2));
  const [first, second] = actions.save.mock.calls.map(([input]) => input);
  expect(second).toEqual(first);
});

it("says what is missing", async () => {
  const user = userEvent.setup();
  showEditor();
  await user.click(button("Issue invoice"));
  expect(screen.getByRole("alert").textContent).toContain("Add at least one line");
  await user.click(button("Add something else"));
  await user.click(button("Save as draft"));
  expect(screen.getByText("Say what this is for.")).toBeTruthy();
  expect(actions.save).not.toHaveBeenCalled();
});

it("saves a draft again with the next revision", async () => {
  const user = userEvent.setup();
  showEditor({ id: "i", revision: 3 });
  await user.click(button("Save as draft"));
  await screen.findByText("Saved");
  await user.click(button("Save as draft"));
  await waitFor(() => expect(actions.save).toHaveBeenCalledTimes(2));
  expect(actions.save.mock.calls.map(([input]) => input.revision)).toEqual([3, 4]);
  expect(router.push).not.toHaveBeenCalled();
});

it("takes one payment for several invoices and opens the receipt", async () => {
  const user = userEvent.setup();
  render(<PaymentForm clinicId="c" patientId="p" invoices={[{ id: "a", number: "INV-1", limitMinor: 100_000 }, { id: "b", number: "INV-2", limitMinor: 50_000 }]} />);
  expect(button("Record payment of Rs 1,500")).toBeTruthy();
  await user.clear(field(/^INV-1/));
  await user.type(field(/^INV-1/), "1000.01");
  expect(screen.getByText("Enter Rs 1,000 or less.")).toBeTruthy();
  expect(button(/Record payment/).disabled).toBe(true);
  await user.clear(field(/^INV-1/));
  await user.selectOptions(field("Method"), "easypaisa");
  expect(button(/Record payment/).disabled).toBe(true);
  expect(screen.getByText(/MediDesk does not check this with Easypaisa/)).toBeTruthy();
  await user.type(field("Transaction number"), "TX-1");
  await user.click(button("Record payment of Rs 500"));
  await waitFor(() => expect(router.push).toHaveBeenCalledOnce());
  const sent = actions.pay.mock.calls[0]![0];
  expect(sent).toMatchObject({ method: "easypaisa", reference: "TX-1", allocations: [{ invoiceId: "b", amountMinor: 50_000 }] });
  expect(router.push).toHaveBeenCalledWith(`/app/billing/payments/${sent.id}`);
});

it("refunds only with a reason and a confirmation", async () => {
  const user = userEvent.setup();
  render(<RefundForm clinicId="c" paymentId="pay" method="cash" invoices={[{ id: "a", number: "INV-1", limitMinor: 100_000 }]} />);
  expect(button("Refund Rs 1,000").disabled).toBe(true);
  await user.type(field("Reason"), "Paid twice");
  await user.click(button("Refund Rs 1,000"));
  expect(actions.refund).not.toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: "Record refund" }));
  await waitFor(() => expect(actions.refund).toHaveBeenCalledWith(expect.objectContaining({ paymentId: "pay", reason: "Paid twice", allocations: [{ invoiceId: "a", amountMinor: 100_000 }] })));
});

const INVOICE: Invoice = {
  id: "i", patient_id: "p", appointment_id: null, doctor_id: null, doctor_name: "Dr Sana", patient: PARTIES.patient, status: "issued", number: "INV-000001", revision: 1, note: "",
  subtotal_minor: 200_000, discount_minor: 50_000, discount_reason: "Staff family", tax_minor: 0, total_minor: 150_000, paid_minor: 100_000, issued: PARTIES, issued_at: "2026-12-28T10:00:00Z", issued_by: "Hina",
  voided_at: null, voided_by: null, void_reason: null, items: [{ serviceId: null, description: "Consultation", quantity: 1, unitPriceMinor: 200_000 }], payments: [],
};

it("prints an invoice with what is left to pay, but not why a discount was given", () => {
  const show = (invoice: Invoice) => <InvoiceSheet invoice={invoice} number="INV-000001" parties={PARTIES} issuedAt="2026-12-28T10:00:00Z" timezone="Asia/Karachi" />;
  const { rerender } = render(show(INVOICE));
  const sheet = screen.getByRole("article", { name: "Invoice INV-000001" });
  expect(sheet.textContent).toContain("Left to payRs 500");
  expect(sheet.textContent).not.toMatch(/Staff family|Tax|CANCELLED/);
  rerender(show({ ...INVOICE, status: "voided", paid_minor: 0 }));
  expect(sheet.textContent).toContain("Nothing is owed");
  expect(sheet.textContent).not.toContain("Left to pay");
});

it("shows refunds on the receipt", () => {
  const payment: Payment = {
    id: "pay", patient_id: "p", number: "RCT-000001", amount_minor: 100_000, method: "jazzcash", reference: "TX-1", issued: PARTIES, received_at: "2026-12-28T10:00:00Z", received_by: "Hina",
    invoices: [{ id: "i", number: "INV-000001", amount_minor: 100_000, refundable_minor: 70_000 }],
    refunds: [{ id: "r", number: "RFD-000001", amount_minor: 30_000, method: "cash", reference: "", reason: "Paid twice", refunded_at: "2026-12-28T11:00:00Z", refunded_by: "Owner" }],
  };
  render(<ReceiptSheet payment={payment} timezone="Asia/Karachi" />);
  const text = screen.getByRole("article").textContent;
  expect(text).toContain("Kept by the clinicRs 700");
  expect(text).toContain("TX-1");
  expect(text).not.toContain("Paid twice");
});
