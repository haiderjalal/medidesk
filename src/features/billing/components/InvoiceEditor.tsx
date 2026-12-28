"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { discardInvoiceAction, saveInvoiceAction } from "@/features/billing/actions/billing.actions";
import { addUp, checkDiscount, checkLine, toItems, type DraftLine } from "@/features/billing/invoiceDraft";
import type { InvoiceItem } from "@/features/billing/schemas/billingSchemas";
import { PatientPicker, type PickedPatient } from "@/features/patients/components/PatientPicker";
import { useActionRunner } from "@/hooks/useActionRunner";
import { formatMoney, toMoneyInput } from "@/lib/money";

const MAX_LINES = 50;

export interface InvoiceDraft {
  id: string | null;
  revision: number;
  patient: PickedPatient | null;
  appointmentId: string | null;
  doctorId: string | null;
  items: InvoiceItem[];
  discountMinor: number;
  discountReason: string;
  note: string;
}

interface InvoiceEditorProps {
  clinicId: string;
  draft: InvoiceDraft;
  services: { id: string; name: string; feeMinor: number }[];
  doctors: { id: string; name: string }[];
}

const toLine = (item: InvoiceItem): DraftLine => ({ key: crypto.randomUUID(), serviceId: item.serviceId, description: item.description, quantity: String(item.quantity), price: toMoneyInput(item.unitPriceMinor) });

export function InvoiceEditor({ clinicId, draft, services, doctors }: InvoiceEditorProps): ReactElement {
  const router = useRouter();
  const { run, isPending, error } = useActionRunner();
  // Kept for as long as the form is open, so pressing the button again after a lost answer does not make a second invoice.
  const [invoiceId] = useState(() => draft.id ?? crypto.randomUUID());
  const [revision, setRevision] = useState(draft.revision);
  const [patient, setPatient] = useState(draft.patient);
  const [doctorId, setDoctorId] = useState(draft.doctorId ?? "");
  const [lines, setLines] = useState(() => draft.items.map(toLine));
  const [discount, setDiscount] = useState(draft.discountMinor ? toMoneyInput(draft.discountMinor) : "");
  const [discountReason, setDiscountReason] = useState(draft.discountReason);
  const [note, setNote] = useState(draft.note);
  const [showErrors, setShowErrors] = useState(false);
  const [asking, setAsking] = useState<"issue" | "discard" | null>(null);
  const [savedAt, setSavedAt] = useState(0);

  const subtotal = addUp(lines);
  const checked = checkDiscount(discount, discountReason, subtotal);
  const items = toItems(lines);
  const total = subtotal - (checked.amountMinor ?? 0);
  const canSave = patient !== null && items !== null && checked.amountMinor !== null;
  const canIssue = canSave && items.length > 0 && !checked.reasonError;

  const change = (key: string, next: Partial<DraftLine>) => setLines((current) => current.map((line) => (line.key === key ? { ...line, ...next } : line)));
  const addService = (id: string) => {
    const service = services.find((entry) => entry.id === id);
    if (service) setLines((current) => [...current, toLine({ serviceId: service.id, description: service.name, quantity: 1, unitPriceMinor: service.feeMinor })]);
  };
  const save = (issue: boolean) => {
    if (!patient || !items || checked.amountMinor === null) return;
    const input = { clinicId, invoiceId, revision, patientId: patient.id, appointmentId: draft.appointmentId, doctorId: doctorId || null, items, discountMinor: checked.amountMinor, discountReason, note, issue };
    run(async () => {
      const result = await saveInvoiceAction(input);
      setAsking(null);
      return result;
    }, () => {
      setRevision(revision + 1);
      setSavedAt(revision + 1);
      if (issue || !draft.id) router.push(`/app/billing/invoices/${invoiceId}`);
    });
  };
  const attempt = (isAllowed: boolean, action: () => void) => {
    setShowErrors(!isAllowed);
    if (isAllowed) action();
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="grid gap-4 lg:grid-cols-2">
          {draft.id || draft.appointmentId ? <div className="self-start rounded-xl border border-line bg-background px-4 py-2.5"><p className="text-xs text-muted">Patient</p><p><span className="font-semibold">{patient?.name}</span> <span className="text-muted">{patient?.number}</span></p></div> : <PatientPicker clinicId={clinicId} value={patient} onChange={setPatient} />}
          <SelectField label="Doctor" hint="Used in the report by doctor." value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
            <option value="">No doctor</option>
            {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
          </SelectField>
        </div>
      </Card>
      <Card title="What it is for">
        {lines.length === 0 ? <p className="text-muted">Nothing added yet.</p> : (
          <ol className="divide-y divide-line">
            {lines.map((line, index) => {
              const errors = showErrors ? checkLine(line) : {};
              const name = `line ${index + 1}`;
              return (
                <li key={line.key}>
                  <fieldset className="grid grid-cols-[5rem_1fr_auto] items-start gap-3 py-4 first:pt-0 sm:grid-cols-[1fr_5rem_9rem_7rem_auto]">
                    <legend className="sr-only">Line {index + 1}</legend>
                    <div className="col-span-3 sm:col-span-1"><TextField label="Description" autoComplete="off" maxLength={160} value={line.description} error={errors.description} readOnly={line.serviceId !== null} className="read-only:bg-background" onChange={(event) => change(line.key, { description: event.target.value })} /></div>
                    <TextField label="Quantity" inputMode="numeric" autoComplete="off" maxLength={3} value={line.quantity} error={errors.quantity} onChange={(event) => change(line.key, { quantity: event.target.value })} />
                    <TextField label="Price (Rs)" inputMode="decimal" autoComplete="off" maxLength={14} value={line.price} error={errors.price} readOnly={line.serviceId !== null} className="read-only:bg-background" onChange={(event) => change(line.key, { price: event.target.value })} />
                    <p className="hidden pt-9 text-end font-semibold tabular-nums sm:block">{formatMoney(addUp([line]))}</p>
                    <Button variant="ghost" className="mt-6.5 px-3" aria-label={`Remove ${line.description || name}`} onClick={() => setLines((current) => current.filter(({ key }) => key !== line.key))}><Trash2 aria-hidden="true" /></Button>
                  </fieldset>
                </li>
              );
            })}
          </ol>
        )}
        {lines.length < MAX_LINES ? (
          <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
            {services.length > 0 ? (
              <div className="min-w-0 flex-1 basis-60">
                <SelectField label="Add a service" value="" onChange={(event) => addService(event.target.value)}>
                  <option value="">Choose a service</option>
                  {services.map((service) => <option key={service.id} value={service.id}>{service.name}, {formatMoney(service.feeMinor)}</option>)}
                </SelectField>
              </div>
            ) : null}
            <Button variant="outline" onClick={() => setLines((current) => [...current, { key: crypto.randomUUID(), serviceId: null, description: "", quantity: "1", price: "" }])}><Plus aria-hidden="true" />Add something else</Button>
          </div>
        ) : null}
      </Card>
      <Card title="Total">
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <TextField label="Discount (Rs)" inputMode="decimal" autoComplete="off" maxLength={14} value={discount} error={checked.amountError} onChange={(event) => setDiscount(event.target.value)} />
          <TextField label="Reason for the discount" autoComplete="off" maxLength={300} value={discountReason} error={showErrors ? checked.reasonError : undefined} hint="Kept in your records, not printed." onChange={(event) => setDiscountReason(event.target.value)} />
        </div>
        <div className="mt-4"><TextField label="Note on the invoice (optional)" autoComplete="off" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></div>
        <p className="mt-5 flex items-baseline justify-between gap-4 border-t border-line pt-4"><span className="font-semibold">To pay</span><span className="font-heading text-2xl font-extrabold tabular-nums">{formatMoney(total)}</span></p>
      </Card>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {showErrors && !canIssue ? <Notice tone="danger">{!patient ? "Choose a patient first." : lines.length === 0 ? "Add at least one line first." : "Please check the highlighted fields."}</Notice> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={isPending} onClick={() => attempt(canIssue, () => setAsking("issue"))}>Issue invoice</Button>
        <Button variant="outline" disabled={isPending} onClick={() => attempt(canSave, () => save(false))}>{isPending ? "Saving…" : "Save as draft"}</Button>
        {draft.id ? <Button variant="ghost" disabled={isPending} onClick={() => setAsking("discard")}>Discard draft</Button> : null}
        <span role="status" className="text-muted">{savedAt > 0 && savedAt === revision && !isPending ? "Saved" : ""}</span>
      </div>
      <ConfirmationDialog
        open={asking === "issue"}
        onOpenChange={(open) => { if (!open) setAsking(null); }}
        title={`Issue this invoice for ${formatMoney(total)}?`}
        description="It gets a number and can no longer be changed. A mistake is fixed by cancelling it and making a new one."
        confirmLabel="Issue invoice"
        dismissLabel="Go back"
        tone="primary"
        isPending={isPending}
        onConfirm={() => save(true)}
      />
      <ConfirmationDialog
        open={asking === "discard"}
        onOpenChange={(open) => { if (!open) setAsking(null); }}
        title="Discard this draft?"
        description="It disappears from your lists. Nothing was charged."
        confirmLabel="Discard draft"
        dismissLabel="Keep it"
        isPending={isPending}
        onConfirm={() => run(() => discardInvoiceAction({ clinicId, invoiceId }), () => router.push("/app/billing/invoices"))}
      />
    </div>
  );
}
