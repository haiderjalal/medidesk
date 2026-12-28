"use client";

import { Activity, ClipboardList, FileText, Plus, Stethoscope, Syringe, Trash2 } from "lucide-react";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { DIAGNOSIS_STATUS, NOTE_FIELDS, NOTE_LABELS, type DiagnosisDraft, type DiagnosisStatus, type NoteDraft, type NoteProblems, type ProcedureDraft } from "@/features/consultations/note";
import { MAX_DIAGNOSES, MAX_PROCEDURES, NOTE_LIMITS, PROCEDURE_LIMITS, type NoteTemplate } from "@/features/consultations/schemas/consultationSchemas";
import { QuestionFields } from "@/features/intake/components/QuestionFields";
import { calculateBmi, readVitals, VITAL_TYPES, VITALS } from "@/features/consultations/vitals";

interface NoteFieldsProps {
  value: NoteDraft;
  onChange: (value: NoteDraft) => void;
  problems: NoteProblems;
  template: NoteTemplate;
}

/** Used both for writing a note and for correcting one. */
export function NoteFields({ value, onChange, problems, template }: NoteFieldsProps): ReactElement {
  const bmi = calculateBmi(readVitals(value.vitals).values);
  const setDiagnosis = (key: string, change: Partial<DiagnosisDraft>) =>
    onChange({ ...value, diagnoses: value.diagnoses.map((diagnosis) => (diagnosis.key === key ? { ...diagnosis, ...change } : diagnosis)) });
  const addDiagnosis = () => onChange({ ...value, diagnoses: [...value.diagnoses, { key: crypto.randomUUID(), description: "", code: "", status: "provisional" }] });
  const setProcedure = (key: string, change: Partial<ProcedureDraft>) =>
    onChange({ ...value, procedures: value.procedures.map((procedure) => (procedure.key === key ? { ...procedure, ...change } : procedure)) });
  const addProcedure = () => onChange({ ...value, procedures: [...value.procedures, { key: crypto.randomUUID(), name: "", site: "", performed_by: "", outcome: "" }] });
  return (
    <>
      <Card title="Measurements" icon={Activity} accent="var(--color-coral)" action={bmi === null ? null : <p className="font-semibold whitespace-nowrap">BMI {bmi}</p>}>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {VITAL_TYPES.map((type) => (
            <TextField
              key={type}
              label={`${VITALS[type].label} (${VITALS[type].unit})`}
              inputMode="decimal"
              autoComplete="off"
              maxLength={7}
              value={value.vitals[type] ?? ""}
              error={problems.vitals[type]}
              onChange={(event) => onChange({ ...value, vitals: { ...value.vitals, [type]: event.target.value } })}
            />
          ))}
        </div>
      </Card>
      <Card title="Note" icon={FileText}>
        <div className="space-y-5">
          {NOTE_FIELDS.map((field) => {
            const { label, hint, isShort } = NOTE_LABELS[field];
            const shared = { label, hint, value: value.note[field], onChange: (event: { target: { value: string } }) => onChange({ ...value, note: { ...value.note, [field]: event.target.value } }) };
            return isShort
              ? <TextField key={field} dir="auto" autoComplete="off" maxLength={NOTE_LIMITS.short} {...shared} />
              : <TextAreaField key={field} maxLength={NOTE_LIMITS.long} {...shared} />;
          })}
        </div>
      </Card>
      {template.questions.length > 0 ? (
        <Card title={template.name} description="Leave out anything that does not apply." icon={ClipboardList} accent="var(--color-electric)">
          <div className="space-y-5"><QuestionFields questions={template.questions} answers={value.answers} onAnswer={(id, answer) => onChange({ ...value, answers: { ...value.answers, [id]: answer } })} /></div>
        </Card>
      ) : null}
      <Card title="Diagnoses" icon={Stethoscope} accent="var(--color-lavender)">
        <div className="space-y-4">
          {value.diagnoses.length === 0 ? <p className="text-muted">None added.</p> : (
            <ul className="space-y-4">
              {value.diagnoses.map((diagnosis, index) => (
                <li key={diagnosis.key} className="grid items-start gap-3 rounded-xl border border-line p-4 sm:grid-cols-[1fr_7rem_10rem_auto]">
                  <TextField label="Diagnosis" dir="auto" autoComplete="off" maxLength={300} value={diagnosis.description} error={problems.diagnoses[diagnosis.key]} onChange={(event) => setDiagnosis(diagnosis.key, { description: event.target.value })} />
                  <TextField label="Code (optional)" autoComplete="off" maxLength={20} placeholder="ICD-10" value={diagnosis.code} onChange={(event) => setDiagnosis(diagnosis.key, { code: event.target.value })} />
                  <SelectField label="Certainty" value={diagnosis.status} onChange={(event) => setDiagnosis(diagnosis.key, { status: event.target.value as DiagnosisStatus })}>
                    {Object.entries(DIAGNOSIS_STATUS).map(([status, { label }]) => <option key={status} value={status}>{label}</option>)}
                  </SelectField>
                  <Button variant="ghost" className="sm:mt-6.5" aria-label={`Remove diagnosis ${index + 1}`} onClick={() => onChange({ ...value, diagnoses: value.diagnoses.filter(({ key }) => key !== diagnosis.key) })}><Trash2 aria-hidden="true" /></Button>
                </li>
              ))}
            </ul>
          )}
          {value.diagnoses.length < MAX_DIAGNOSES ? <Button variant="outline" onClick={addDiagnosis}><Plus aria-hidden="true" />Add a diagnosis</Button> : null}
        </div>
      </Card>
      <Card title="Procedures done" icon={Syringe} accent="var(--color-amber)">
        <div className="space-y-4">
          {value.procedures.length === 0 ? <p className="text-muted">None added.</p> : (
            <ul className="space-y-4">
              {value.procedures.map((procedure, index) => (
                <li key={procedure.key} className="grid gap-3 rounded-xl border border-line p-4 sm:grid-cols-2">
                  <TextField label="Procedure" dir="auto" autoComplete="off" maxLength={PROCEDURE_LIMITS.name} value={procedure.name} error={problems.procedures[procedure.key]} onChange={(event) => setProcedure(procedure.key, { name: event.target.value })} />
                  <TextField label="Where on the body (optional)" dir="auto" autoComplete="off" maxLength={PROCEDURE_LIMITS.site} value={procedure.site} onChange={(event) => setProcedure(procedure.key, { site: event.target.value })} />
                  <TextField label="Done by (optional)" hint="Only if it was not you." dir="auto" autoComplete="off" maxLength={PROCEDURE_LIMITS.performed_by} value={procedure.performed_by} onChange={(event) => setProcedure(procedure.key, { performed_by: event.target.value })} />
                  <TextAreaField label="Result (optional)" maxLength={PROCEDURE_LIMITS.outcome} value={procedure.outcome} onChange={(event) => setProcedure(procedure.key, { outcome: event.target.value })} />
                  <div className="sm:col-span-2"><Button variant="ghost" onClick={() => onChange({ ...value, procedures: value.procedures.filter(({ key }) => key !== procedure.key) })}><Trash2 aria-hidden="true" />Remove<span className="sr-only"> procedure {index + 1}</span></Button></div>
                </li>
              ))}
            </ul>
          )}
          {value.procedures.length < MAX_PROCEDURES ? <Button variant="outline" onClick={addProcedure}><Plus aria-hidden="true" />Add a procedure</Button> : null}
        </div>
      </Card>
    </>
  );
}
