"use client";

import Link from "next/link";
import { useState, type ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { usePatientSearch } from "@/features/patients/usePatientSearch";
import { formatPhone } from "@/lib/phone";

export interface PickedPatient {
  id: string;
  name: string;
  number: string;
}

interface PatientPickerProps {
  clinicId: string;
  value: PickedPatient | null;
  onChange: (patient: PickedPatient | null) => void;
}

export function PatientPicker({ clinicId, value, onChange }: PatientPickerProps): ReactElement {
  const [query, setQuery] = useState("");
  const { results, isSearching, error, search } = usePatientSearch(null);
  if (value) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-background px-4 py-2.5">
        <p><span className="block text-xs text-muted">Patient</span><span className="font-semibold">{value.name}</span> <span className="text-muted">{value.number}</span></p>
        <Button variant="ghost" onClick={() => onChange(null)}>Change patient</Button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <TextField
        label="Patient"
        type="search"
        autoComplete="off"
        maxLength={120}
        placeholder="Name, phone, CNIC or patient number"
        value={query}
        error={error ?? undefined}
        onChange={(event) => {
          setQuery(event.target.value);
          search({ clinicId, query: event.target.value, status: "active", page: 1 });
        }}
      />
      <p role="status" className="sr-only">{isSearching ? "Searching" : results && query ? `${results.total} found` : ""}</p>
      {query.trim() && results ? (
        <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {results.patients.map((patient) => (
            <li key={patient.id}>
              <button type="button" className="w-full cursor-pointer px-4 py-2.5 text-start hover:bg-secondary/8" onClick={() => onChange({ id: patient.id, name: patient.full_name, number: patient.patient_number })}>
                <span className="block font-semibold">{patient.full_name}</span>
                <span className="block text-xs text-muted">{[patient.patient_number, patient.phone_e164 && formatPhone(patient.phone_e164)].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
          {results.patients.length === 0 ? <li className="px-4 py-3 text-muted">Nobody matches. <Link className="link" href="/app/patients/new">Register a new patient</Link></li> : null}
        </ul>
      ) : null}
    </div>
  );
}
