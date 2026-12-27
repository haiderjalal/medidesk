"use client";

import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useState, type ReactElement } from "react";

import { Avatar } from "@/components/shared/Avatar";
import { Notice } from "@/components/shared/Notice";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { PATIENT_STATUS } from "@/features/patients/labels";
import type { PatientSummary } from "@/features/patients/repositories/patient.repository";
import type { SearchPatientsInput } from "@/features/patients/schemas/patientSchemas";
import { usePatientSearch } from "@/features/patients/usePatientSearch";
import { formatAge } from "@/lib/dates/format";
import { formatPhone } from "@/lib/phone";

interface PatientDirectoryProps {
  clinicId: string;
  today: string;
  pageSize: number;
  initial: { patients: PatientSummary[]; total: number };
}

export function PatientDirectory({ clinicId, today, pageSize, initial }: PatientDirectoryProps): ReactElement {
  const [filters, setFilters] = useState<SearchPatientsInput>({ clinicId, query: "", status: "active", page: 1 });
  const { results, isSearching, error, search } = usePatientSearch(initial);
  const { patients, total } = results ?? initial;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const change = (next: Partial<SearchPatientsInput>) => {
    const updated = { ...filters, page: 1, ...next };
    setFilters(updated);
    search(updated);
  };
  return (
    <div className="space-y-5">
      <div role="search" className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <TextField label="Find a patient" type="search" autoComplete="off" placeholder="Name, phone, CNIC or patient number" maxLength={120} value={filters.query} onChange={(event) => change({ query: event.target.value })} adornment={<Search aria-hidden="true" size={18} className="me-2.5 text-muted" />} />
        <SelectField label="Show" value={filters.status} onChange={(event) => change({ status: event.target.value as SearchPatientsInput["status"] })}>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="deceased">Deceased</option>
          <option value="all">Everyone</option>
        </SelectField>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <p role="status" className="text-xs text-muted">{isSearching ? "Searching…" : `${total} ${total === 1 ? "patient" : "patients"}`}</p>
      {patients.length === 0 ? (
        <p className="rounded-xl bg-background px-4 py-10 text-center text-muted">{filters.query ? "Nobody matches. Check the spelling, or register them as a new patient." : "No patients here yet."}</p>
      ) : (
        <ul className={`divide-y divide-line transition-opacity ${isSearching ? "opacity-60" : ""}`}>
          {patients.map((patient) => (
            <li key={patient.id}>
              <Link href={`/app/patients/${patient.id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-secondary/5">
                <Avatar name={patient.full_name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-primary">{patient.full_name}</span>
                  <span className="block text-xs text-muted">
                    {[patient.patient_number, patient.date_of_birth && formatAge(patient.date_of_birth, patient.dob_is_estimated, today), patient.phone_e164 && formatPhone(patient.phone_e164), patient.city].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {patient.status === "active" ? null : <StatusBadge {...PATIENT_STATUS[patient.status]} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="grid grid-cols-3 items-center">
          <span>{filters.page > 1 ? <Button variant="outline" onClick={() => change({ page: filters.page - 1 })}><ArrowLeft aria-hidden="true" />Previous</Button> : null}</span>
          <span className="text-center text-muted tabular-nums">Page {filters.page} of {pages}</span>
          <span className="text-end">{filters.page < pages ? <Button variant="outline" onClick={() => change({ page: filters.page + 1 })}>Next<ArrowRight aria-hidden="true" /></Button> : null}</span>
        </nav>
      ) : null}
    </div>
  );
}
