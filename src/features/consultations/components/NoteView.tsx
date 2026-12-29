import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { DIAGNOSIS_STATUS, NOTE_FIELDS, NOTE_LABELS } from "@/features/consultations/note";
import type { NoteContent, NoteTemplate } from "@/features/consultations/schemas/consultationSchemas";
import { AnswerList } from "@/features/intake/components/AnswerList";
import { describeVitals } from "@/features/consultations/vitals";

/** A note as text, without empty sections. */
export function NoteView({ content, template }: { content: NoteContent; template: NoteTemplate }): ReactElement {
  const vitals = describeVitals(content.vitals);
  const written = NOTE_FIELDS.filter((field) => content.note[field].trim());
  const answered = template.questions.filter(({ id }) => content.answers[id]);
  if (written.length + vitals.length + content.diagnoses.length + answered.length + content.procedures.length === 0) return <p className="text-muted">Nothing has been written yet.</p>;
  return (
    <div className="space-y-5">
      {vitals.length > 0 ? (
        <dl className="grid grid-cols-2 gap-4 rounded-xl bg-background p-4 sm:grid-cols-3">
          {vitals.map(({ label, text }) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-semibold">{text}</dd></div>)}
        </dl>
      ) : null}
      {content.diagnoses.length > 0 ? (
        <div>
          <h3 className="font-bold">Diagnoses</h3>
          <ul className="mt-1.5 space-y-2">
            {content.diagnoses.map((diagnosis, index) => (
              <li key={index} className="flex flex-wrap items-center gap-2"><span dir="auto" className="font-medium break-words">{diagnosis.description}</span>{diagnosis.code ? <span className="text-muted">{diagnosis.code}</span> : null}<StatusBadge {...DIAGNOSIS_STATUS[diagnosis.status]} /></li>
            ))}
          </ul>
        </div>
      ) : null}
      {content.procedures.length > 0 ? (
        <div>
          <h3 className="font-bold">Procedures done</h3>
          <ul className="mt-1.5 space-y-2">
            {content.procedures.map((procedure, index) => (
              <li key={index} dir="auto" className="break-words">
                <p><span className="font-medium">{procedure.name}</span>{procedure.site ? `, ${procedure.site}` : null}{procedure.performed_by ? <span className="text-muted"> by {procedure.performed_by}</span> : null}</p>
                {procedure.outcome ? <p className="leading-relaxed whitespace-pre-wrap">{procedure.outcome}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {written.map((field) => (
        <div key={field}>
          <h3 className="font-bold">{NOTE_LABELS[field].label}</h3>
          <p dir="auto" className="mt-1 leading-relaxed break-words whitespace-pre-wrap">{content.note[field]}</p>
        </div>
      ))}
      {answered.length > 0 ? (
        <div>
          <h3 className="font-bold">{template.name}</h3>
          <div className="mt-1.5"><AnswerList questions={answered} answers={content.answers} /></div>
        </div>
      ) : null}
    </div>
  );
}
