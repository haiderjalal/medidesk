"use client";

import { useState, type ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { revealIdentifierAction } from "@/features/patients/actions/patient.actions";

interface IdentifierValueProps {
  label: string;
  lastFour: string;
  item: { clinicId: string; patientId: string; itemId: string };
}

/** Hidden until asked for. The database records who asked. */
export function IdentifierValue({ label, lastFour, item }: IdentifierValueProps): ReactElement {
  const [value, setValue] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const reveal = async () => {
    setIsPending(true);
    const result = await revealIdentifierAction(item).catch(() => null);
    setIsPending(false);
    if (result?.success) setValue(result.data);
    setError(result?.success ? null : (result?.message ?? "Could not reach the server."));
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-muted tabular-nums">{value ? value.replace(/^([0-9]{5})([0-9]{7})([0-9])$/, "$1-$2-$3") : `•••• ${lastFour}`}</p>
        {error ? <p role="alert" className="text-xs text-danger-text">{error}</p> : null}
      </div>
      <Button variant="ghost" disabled={isPending} aria-label={value ? `Hide ${label}` : `Show full ${label}`} onClick={() => (value ? setValue(null) : void reveal())}>{value ? "Hide" : "Show"}</Button>
    </div>
  );
}
