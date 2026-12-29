import { z } from "zod";

import { describeVitalProblem, VITAL_TYPES, type VitalType } from "@/features/consultations/vitals";
import { answersSchema, questionSchema } from "@/features/intake/schemas/intakeSchemas";
import { clinicalText } from "@/lib/clinicalText";

export const MAX_DIAGNOSES = 20;
export const MAX_PROCEDURES = 20;
export const PROCEDURE_LIMITS = { name: 200, site: 200, performed_by: 120, outcome: 1000 } as const;
export const NOTE_LIMITS = { short: 500, long: 10_000 } as const;

const storedVitals = z.partialRecord(z.enum(VITAL_TYPES), z.number());

/** What the database returns. Older notes stay readable if the input rules change. */
export const storedNoteSchema = z.object({
  note: z.object({
    chief_complaint: z.string(), subjective: z.string(), objective: z.string(), assessment: z.string(), plan: z.string(), follow_up: z.string(),
  }),
  vitals: storedVitals,
  diagnoses: z.array(z.object({ description: z.string(), code: z.string(), status: z.enum(["provisional", "confirmed", "ruled_out"]) })),
  /** Answers to the template's questions. Notes from before templates have none. */
  answers: answersSchema.default({}),
  procedures: z.array(z.object({ name: z.string(), site: z.string(), performed_by: z.string(), outcome: z.string() })).default([]),
});
export type NoteContent = z.infer<typeof storedNoteSchema>;

export const noteTemplateSchema = z.object({ id: z.uuid(), name: z.string(), questions: z.array(questionSchema) });
export type NoteTemplate = z.infer<typeof noteTemplateSchema>;

const noteContentSchema = z.object({
  note: z.object({
    chief_complaint: clinicalText(NOTE_LIMITS.short),
    subjective: clinicalText(NOTE_LIMITS.long),
    objective: clinicalText(NOTE_LIMITS.long),
    assessment: clinicalText(NOTE_LIMITS.long),
    plan: clinicalText(NOTE_LIMITS.long),
    follow_up: clinicalText(NOTE_LIMITS.short),
  }),
  vitals: storedVitals.refine((values) => Object.entries(values).every(([type, value]) => describeVitalProblem(type as VitalType, value) === null), "Please check the measurements."),
  diagnoses: z.array(z.object({
    description: clinicalText(300).refine((value) => value.trim().length >= 2, "Please name the diagnosis."),
    code: clinicalText(20),
    status: z.enum(["provisional", "confirmed", "ruled_out"]),
  })).max(MAX_DIAGNOSES),
  answers: answersSchema,
  procedures: z.array(z.object({
    name: clinicalText(PROCEDURE_LIMITS.name).refine((value) => value.trim().length >= 2, "Please name the procedure."),
    site: clinicalText(PROCEDURE_LIMITS.site),
    performed_by: clinicalText(PROCEDURE_LIMITS.performed_by),
    outcome: clinicalText(PROCEDURE_LIMITS.outcome),
  })).max(MAX_PROCEDURES),
});

const consultation = { clinicId: z.uuid(), consultationId: z.uuid() };
const reason = clinicalText(500).refine((value) => value.trim().length >= 5, "Please give a reason of at least 5 characters.");

export const startConsultationSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid(), appointmentId: z.uuid().nullable() });
export const saveNoteSchema = z.object({ ...consultation, revision: z.int().min(1), content: noteContentSchema });
export const chooseTemplateSchema = z.object({ ...consultation, revision: z.int().min(1), templateId: z.uuid() });
export const signNoteSchema = z.object({ ...consultation, revision: z.int().min(1) });
export const amendNoteSchema = z.object({ ...consultation, version: z.int().min(1), content: noteContentSchema, reason });
export const cancelConsultationSchema = z.object({ ...consultation, reason: reason.refine((value) => value.length <= 300, "Use at most 300 characters.") });
