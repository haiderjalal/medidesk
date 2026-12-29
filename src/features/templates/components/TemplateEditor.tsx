"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { fromDraftQuestions, QuestionList, toDraftQuestions } from "@/features/intake/components/QuestionList";
import type { Question } from "@/features/intake/schemas/intakeSchemas";
import { saveTemplateAction } from "@/features/templates/actions/template.actions";
import { saveTemplateSchema } from "@/features/templates/schemas/templateSchemas";

interface TemplateEditorProps {
  clinicId: string;
  templateKey: string | null;
  name: string;
  specialtyId: string;
  specialties: { id: string; name: string }[];
  questions: Question[];
}

export function TemplateEditor({ clinicId, templateKey, specialties, ...initial }: TemplateEditorProps): ReactElement {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [specialtyId, setSpecialtyId] = useState(initial.specialtyId);
  const [questions, setQuestions] = useState(() => toDraftQuestions(initial.questions));
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const save = async () => {
    const input = { clinicId, templateKey, name, specialtyId, questions: fromDraftQuestions(questions) };
    const parsed = saveTemplateSchema.safeParse(input);
    // "questions.0.label" and "name"
    setProblems(parsed.success ? {} : Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.slice(0, 3).join("."), issue.message])));
    setMessage(parsed.success ? null : "Please check the highlighted fields.");
    if (!parsed.success) return;
    setIsPending(true);
    const result = await saveTemplateAction(input).catch(() => null);
    setIsPending(false);
    if (result?.success) return router.push("/app/clinical-templates");
    setMessage(result?.message ?? "Could not reach the server. Check your connection and try again.");
  };

  return (
    <form method="post" noValidate className="space-y-6" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Template name" maxLength={120} autoComplete="off" error={problems.name} value={name} onChange={(event) => setName(event.target.value)} />
        <SelectField label="Specialty" error={problems.specialtyId} value={specialtyId} onChange={(event) => setSpecialtyId(event.target.value)}>
          <option value="">Choose one</option>
          {specialties.map(({ id, name: label }) => <option key={id} value={id}>{label}</option>)}
        </SelectField>
      </div>
      <QuestionList questions={questions} onChange={setQuestions} problems={problems} canRequire={false} />
      {message ? <Notice tone="danger">{message}</Notice> : null}
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save template"}</Button>
    </form>
  );
}
