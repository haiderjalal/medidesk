import type { ReactElement } from "react";

import { GENDER_LABELS } from "@/features/patients/labels";
import type { PrintedPrescription } from "@/features/prescriptions/repositories/prescription.repository";
import { formatAge, formatDate, getToday } from "@/lib/dates/format";

const DIRECTIONS = [["dose", "Dose"], ["frequency", "How often"], ["duration", "For how long"], ["quantity", "Quantity"]] as const;

/** The printed page. Everything on it was fixed when it was signed. */
export function PrescriptionSheet({ prescription, timezone }: { prescription: PrintedPrescription; timezone: string }): ReactElement {
  const { doctor, clinic, patient } = prescription.issued;
  const signedOn = getToday(timezone, new Date(prescription.signed_at));
  const patientFacts = [
    patient.number,
    patient.gender === "unknown" ? null : GENDER_LABELS[patient.gender],
    patient.date_of_birth ? formatAge(patient.date_of_birth, patient.dob_is_estimated, signedOn) : null,
  ];
  const isVoid = prescription.status === "voided";
  return (
    <article aria-label={`Prescription ${prescription.number}`} className="relative isolate overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-10 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
      {isVoid ? <p aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center font-heading text-[9rem] font-extrabold text-danger/25 -rotate-24 print:fixed">VOID</p> : null}
      <header className="flex flex-wrap justify-between gap-x-10 gap-y-4 border-b-2 border-primary pb-5">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold break-words">{doctor.name}</h2>
          {[doctor.qualifications, doctor.specialty].filter(Boolean).map((line) => <p key={line} className="break-words">{line}</p>)}
          <p>Registration no. {doctor.registration_number}</p>
        </div>
        <div className="min-w-0 sm:text-end">
          <p className="text-base font-bold break-words">{clinic.name}</p>
          {[clinic.address, clinic.phone].filter(Boolean).map((line) => <p key={line} className="break-words text-muted print:text-foreground">{line}</p>)}
        </div>
      </header>
      {isVoid ? <p className="mt-4 rounded-lg border-2 border-danger-text px-3 py-2 font-bold text-danger-text">VOID. Do not dispense.</p> : null}
      <div className="flex flex-wrap justify-between gap-x-10 gap-y-2 border-b border-line py-4">
        <div className="min-w-0"><p dir="auto" className="text-base font-bold break-words">{patient.name}</p><p>{patientFacts.filter(Boolean).join(" · ")}</p></div>
        <div className="sm:text-end"><p className="font-semibold">{prescription.number}</p><p>{formatDate(prescription.signed_at, timezone)}</p></div>
      </div>
      <p aria-hidden="true" className="mt-5 font-heading text-3xl font-extrabold text-primary">Rx</p>
      <ol className="mt-3 space-y-5">
        {prescription.items.map((item, index) => (
          <li key={index} className="flex gap-3 break-inside-avoid">
            <span className="w-5 shrink-0 text-base font-bold">{index + 1}.</span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-base font-bold break-words"><bdi>{item.medicine}</bdi>{item.strength ? <> <bdi>{item.strength}</bdi></> : null}</p>
              {/* Labelled, because Urdu and English values in one line could be read in the wrong order. */}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 print:grid-cols-4">
                {DIRECTIONS.filter(([key]) => item[key]).map(([key, label]) => <div key={key} className="min-w-0"><dt className="text-xs text-muted print:text-foreground">{label}</dt><dd className="font-medium break-words"><bdi>{item[key]}</bdi></dd></div>)}
              </dl>
              {item.instructions ? <p dir="auto" className="leading-loose break-words">{item.instructions}</p> : null}
            </div>
          </li>
        ))}
      </ol>
      {prescription.advice ? <div className="mt-6 break-inside-avoid border-t border-line pt-4"><p className="font-bold">Advice</p><p dir="auto" className="mt-1 leading-loose break-words whitespace-pre-wrap">{prescription.advice}</p></div> : null}
      <footer className="mt-20 flex break-inside-avoid justify-end">
        <div className="w-64 border-t border-foreground pt-2 text-center"><p>Signature</p><p className="font-semibold break-words">{doctor.name}</p></div>
      </footer>
    </article>
  );
}
