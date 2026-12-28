"use client";

import { FileSignature, MessageSquareText, Pill, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { SaveIndicator } from "@/components/shared/SaveIndicator";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { discardPrescriptionAction, savePrescriptionAction, signPrescriptionAction } from "@/features/prescriptions/actions/prescription.actions";
import { AllergyWarnings } from "@/features/prescriptions/components/AllergyWarnings";
import { ItemFields } from "@/features/prescriptions/components/ItemFields";
import { SavedSets } from "@/features/prescriptions/components/SavedSets";
import { describeMedicine, EMPTY_ITEM, isComplete, isMissingName, toItemDrafts, toItems, type PrescriptionDraft } from "@/features/prescriptions/items";
import { FREQUENCIES } from "@/features/prescriptions/labels";
import type { Medicine, PrescriptionSet } from "@/features/prescriptions/repositories/medicine.repository";
import type { AllergyWarning, SavedPrescription } from "@/features/prescriptions/repositories/prescription.repository";
import { ADVICE_LIMIT, MAX_ITEMS, type PrescriptionItem } from "@/features/prescriptions/schemas/prescriptionSchemas";
import { useDraft } from "@/hooks/useDraft";

interface PrescriptionEditorProps {
  clinicId: string;
  prescriptionId: string;
  consultationId: string;
  revision: number;
  advice: string;
  items: PrescriptionItem[];
  warnings: AllergyWarning[];
  medicines: Medicine[];
  sets: PrescriptionSet[];
  canSign: boolean;
}

const ALLERGY_CHECK_LIMITS = "The allergy check compares names only. It misses related medicines, and it does not check doses or interactions.";
const LOST_CONNECTION = "Could not reach the server. Reload the page to see whether this worked.";

export function PrescriptionEditor(props: PrescriptionEditorProps): ReactElement {
  const router = useRouter();
  const reference = { clinicId: props.clinicId, prescriptionId: props.prescriptionId };
  const medicineListId = useId();
  const frequencyListId = useId();
  // Null until the first save, and again when the page itself has a newer answer.
  const [savedWarnings, setSavedWarnings] = useState<AllergyWarning[] | null>(null);
  const { value, update, saver, state } = useDraft<PrescriptionDraft, SavedPrescription>({
    value: { advice: props.advice, items: toItemDrafts(props.items.length > 0 ? props.items : [EMPTY_ITEM]) },
    revision: props.revision,
    save: (draft, revision) => savePrescriptionAction({ ...reference, revision, advice: draft.advice, items: toItems(draft.items) }),
    onSaved: (result) => setSavedWarnings(result.warnings),
  });
  const warnings = savedWarnings ?? props.warnings;
  const [asking, setAsking] = useState<"sign" | "discard" | null>(null);
  const [reason, setReason] = useState("");
  const [showMissing, setShowMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const addItems = (items: PrescriptionItem[]) =>
    update({ ...value, items: [...value.items.filter((item) => isMissingName(item) || item.medicine.trim()), ...toItemDrafts(items)].slice(0, MAX_ITEMS) });

  /** Saves first, so the question shows every allergy warning for what is on screen. */
  const askToSign = () => startTransition(async () => {
    setError(null);
    setShowMissing(true);
    if (!isComplete(value.items)) return setError("Add at least one medicine, and give each one a dose and how often to take it.");
    if ((await saver.flush()) !== null) setAsking("sign");
  });
  const sign = () => startTransition(async () => {
    const revision = await saver.flush();
    if (revision === null) return setAsking(null);
    const result = await signPrescriptionAction({ ...reference, revision, allergyReason: reason }).catch(() => null);
    setAsking(null);
    if (result?.success) return saver.finish();
    setError(result?.message ?? LOST_CONNECTION);
    if (result?.code === "ALLERGY_REASON_REQUIRED") {
      // Recorded after the last save, so only the page knows about it.
      setSavedWarnings(null);
      router.refresh();
    }
  });
  const discard = () => startTransition(async () => {
    const result = await discardPrescriptionAction(reference).catch(() => null);
    setAsking(null);
    if (!result?.success) return setError(result?.message ?? LOST_CONNECTION);
    saver.finish();
    router.push(`/app/consultations/${props.consultationId}`);
  });

  return (
    <div className="space-y-6">
      <datalist id={medicineListId}>{props.medicines.map((medicine) => <option key={medicine.id} value={describeMedicine(medicine)} />)}</datalist>
      <datalist id={frequencyListId}>{FREQUENCIES.map((text) => <option key={text} value={text} />)}</datalist>
      <Card title="Medicines" icon={Pill} accent="var(--color-teal)">
        <div className="space-y-4">
          <ol className="space-y-4">
            {value.items.map((item, index) => (
              <ItemFields
                key={item.key}
                item={item}
                position={index + 1}
                showMissing={showMissing}
                medicines={props.medicines}
                medicineListId={medicineListId}
                frequencyListId={frequencyListId}
                onChange={(change) => update({ ...value, items: value.items.map((other) => (other.key === item.key ? { ...other, ...change } : other)) })}
                onRemove={() => update({ ...value, items: value.items.filter(({ key }) => key !== item.key) })}
              />
            ))}
          </ol>
          {value.items.length < MAX_ITEMS ? <Button variant="outline" onClick={() => update({ ...value, items: [...value.items, ...toItemDrafts([EMPTY_ITEM])] })}><Plus aria-hidden="true" />Add a medicine</Button> : null}
          <p className="text-xs text-muted">{ALLERGY_CHECK_LIMITS}</p>
          <SavedSets clinicId={props.clinicId} sets={props.sets} items={toItems(value.items)} onUse={addItems} />
        </div>
      </Card>
      <Card title="Advice" icon={MessageSquareText} accent="var(--color-electric)">
        <TextAreaField label="Advice for the patient" hint="Printed below the medicines. You can write in Urdu." maxLength={ADVICE_LIMIT} value={value.advice} onChange={(event) => update({ ...value, advice: event.target.value })} />
      </Card>
      <div className="sticky bottom-0 z-10 -mx-4 space-y-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-md sm:mx-0 sm:rounded-t-2xl sm:border-x sm:px-6">
        <AllergyWarnings warnings={warnings} />
        {state.status === "failed" ? <Notice tone="danger">{state.message}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {value.items.some(isMissingName) ? <Notice tone="warning">A medicine without a name is not saved.</Notice> : null}
        <div className="flex flex-wrap items-center gap-2">
          <div className="me-auto"><SaveIndicator state={state} /></div>
          <Button variant="ghost" disabled={isPending} onClick={() => setAsking("discard")}>Discard</Button>
          {props.canSign ? <Button disabled={isPending} onClick={askToSign}><FileSignature aria-hidden="true" />Sign prescription</Button> : null}
        </div>
      </div>
      <ConfirmationDialog
        open={asking === "sign"}
        onOpenChange={() => setAsking(null)}
        title="Sign this prescription?"
        description={`After signing it can be printed. It cannot be edited, only voided and replaced. ${ALLERGY_CHECK_LIMITS}`}
        confirmLabel="Sign"
        tone="primary"
        isPending={isPending}
        isBlocked={warnings.length > 0 && reason.trim().length < 5}
        onConfirm={sign}
      >
        {warnings.length > 0 ? (
          <div className="space-y-4">
            <AllergyWarnings warnings={warnings} />
            <TextAreaField label="Why it is right to prescribe this" hint="At least 5 characters. Kept with the prescription, not printed." maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </div>
        ) : null}
      </ConfirmationDialog>
      <ConfirmationDialog
        open={asking === "discard"}
        onOpenChange={() => setAsking(null)}
        title="Discard this draft?"
        description="It was never signed, so no patient has it. You can write a new one afterwards."
        confirmLabel="Discard draft"
        dismissLabel="Keep it"
        isPending={isPending}
        onConfirm={discard}
      />
    </div>
  );
}
