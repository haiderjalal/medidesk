import type { Tone } from "@/components/shared/StatusBadge";
import type { NoteContent } from "@/features/consultations/schemas/consultationSchemas";
import { readVitals, VITAL_TYPES, type VitalTexts } from "@/features/consultations/vitals";

export const NOTE_FIELDS = ["chief_complaint", "subjective", "objective", "assessment", "plan", "follow_up"] as const;
export type NoteField = (typeof NOTE_FIELDS)[number];

export const NOTE_LABELS: Record<NoteField, { label: string; hint?: string; isShort?: boolean }> = {
  chief_complaint: { label: "Main complaint", isShort: true },
  subjective: { label: "Symptoms and history", hint: "What the patient tells you." },
  objective: { label: "Examination", hint: "What you find." },
  assessment: { label: "Assessment", hint: "What you think it is, and why." },
  plan: { label: "Plan", hint: "Tests, treatment and advice." },
  follow_up: { label: "Follow-up", isShort: true },
};

export const DIAGNOSIS_STATUS = {
  provisional: { label: "Provisional", tone: "warning" },
  confirmed: { label: "Confirmed", tone: "success" },
  ruled_out: { label: "Ruled out", tone: "neutral" },
} as const satisfies Record<string, { label: string; tone: Tone }>;
export type DiagnosisStatus = keyof typeof DIAGNOSIS_STATUS;

export const CONSULTATION_STATUS = {
  open: { label: "Not signed", tone: "warning" },
  completed: { label: "Signed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

export interface DiagnosisDraft {
  key: string;
  description: string;
  code: string;
  status: DiagnosisStatus;
}

export type ProcedureDraft = NoteContent["procedures"][number] & { key: string };

/** What is on screen. Unlike saved content, it can hold unfinished entries. */
export interface NoteDraft {
  note: Record<NoteField, string>;
  vitals: VitalTexts;
  diagnoses: DiagnosisDraft[];
  answers: NoteContent["answers"];
  procedures: ProcedureDraft[];
}

export function toDraft({ note, vitals, diagnoses, answers, procedures }: NoteContent): NoteDraft {
  return {
    note,
    vitals: Object.fromEntries(VITAL_TYPES.flatMap((type) => (vitals[type] === undefined ? [] : [[type, String(vitals[type])]]))),
    diagnoses: diagnoses.map((diagnosis, index) => ({ ...diagnosis, key: `saved-${index}` })),
    answers,
    procedures: procedures.map((procedure, index) => ({ ...procedure, key: `saved-${index}` })),
  };
}

export interface NoteProblems {
  vitals: VitalTexts;
  /** By the key of the diagnosis. */
  diagnoses: Record<string, string>;
  procedures: Record<string, string>;
}

const isUnnamed = ({ name }: ProcedureDraft) => name.trim().length < 2;
const isUnfinished = ({ description }: DiagnosisDraft) => description.trim().length < 2;

export function findProblems(draft: NoteDraft): NoteProblems {
  return {
    vitals: readVitals(draft.vitals).problems,
    diagnoses: Object.fromEntries(draft.diagnoses.filter((diagnosis) => isUnfinished(diagnosis) && (diagnosis.description.trim() || diagnosis.code.trim())).map(({ key }) => [key, "Please name the diagnosis."])),
    procedures: Object.fromEntries(draft.procedures.filter((procedure) => isUnnamed(procedure) && [procedure.name, procedure.site, procedure.performed_by, procedure.outcome].some((value) => value.trim())).map(({ key }) => [key, "Please name the procedure."])),
  };
}

export const hasProblems = ({ vitals, diagnoses, procedures }: NoteProblems): boolean => [vitals, diagnoses, procedures].some((problems) => Object.keys(problems).length > 0);

/** Leaves out unfinished entries, so one of them never blocks saving the rest. */
export function toContent(draft: NoteDraft): NoteContent {
  return {
    note: draft.note,
    vitals: readVitals(draft.vitals).values,
    diagnoses: draft.diagnoses.filter((diagnosis) => !isUnfinished(diagnosis)).map(({ description, code, status }) => ({ description: description.trim(), code: code.trim(), status })),
    answers: draft.answers,
    procedures: draft.procedures.filter((procedure) => !isUnnamed(procedure)).map(({ name, site, performed_by, outcome }) => ({ name: name.trim(), site: site.trim(), performed_by: performed_by.trim(), outcome: outcome.trim() })),
  };
}
