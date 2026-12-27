"use client";

import { useEffect, useRef, useState } from "react";

import { searchPatientsAction } from "@/features/patients/actions/patient.actions";
import type { PatientSummary } from "@/features/patients/repositories/patient.repository";
import type { SearchPatientsInput } from "@/features/patients/schemas/patientSchemas";

const TYPING_PAUSE_MS = 300;

interface PatientResults {
  patients: PatientSummary[];
  total: number;
}

interface PatientSearch {
  results: PatientResults | null;
  isSearching: boolean;
  error: string | null;
  search: (input: SearchPatientsInput) => void;
}

/** Waits for a pause in typing, and ignores answers that arrive after a newer question. */
export function usePatientSearch(initial: PatientResults | null): PatientSearch {
  const [results, setResults] = useState(initial);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (input: SearchPatientsInput) => {
    const request = ++latest.current;
    clearTimeout(timer.current);
    setIsSearching(true);
    timer.current = setTimeout(async () => {
      const answer = await searchPatientsAction(input).catch(() => null);
      if (request !== latest.current) return;
      setIsSearching(false);
      if (answer?.success) setResults(answer.data);
      setError(answer?.success ? null : (answer?.message ?? "Could not reach the server. Check your connection and try again."));
    }, TYPING_PAUSE_MS);
  };
  return { results, isSearching, error, search };
}
