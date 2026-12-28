"use client";

import { ArrowUp, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { saveIntakeFormAction } from "@/features/intake/actions/intake.actions";
import { MAX_QUESTIONS, QUESTION_TYPE_LABELS, QUESTION_TYPES, saveFormSchema, type Question } from "@/features/intake/schemas/intakeSchemas";

/** Choices are typed one on each line, and split only when saving. */
type DraftQuestion = Omit<Question, "options"> & { choices: string };

interface IntakeFormEditorProps {
  clinicId: string;
  formId: string | null;
  name: string;
  questions: Question[];
}

const newQuestion = (): DraftQuestion => ({ id: crypto.randomUUID(), label: "", type: "short", required: false, choices: "" });

export function IntakeFormEditor({ clinicId, formId, name: initialName, questions: initial }: IntakeFormEditorProps): ReactElement {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [questions, setQuestions] = useState<DraftQuestion[]>(() => initial.map(({ options, ...question }) => ({ ...question, choices: options.join("\n") })));
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const change = (id: string, changes: Partial<DraftQuestion>) => setQuestions((current) => current.map((question) => (question.id === id ? { ...question, ...changes } : question)));
  const moveUp = (index: number) => setQuestions((current) => {
    const next = [...current];
    next.splice(index - 1, 0, ...next.splice(index, 1));
    return next;
  });

  const save = async () => {
    const input = {
      clinicId, formId, name,
      questions: questions.map(({ choices, ...question }) => ({ ...question, options: question.type === "choice" ? choices.split("\n").map((choice) => choice.trim()).filter(Boolean) : [] })),
    };
    const parsed = saveFormSchema.safeParse(input);
    // "questions.0.label" and "name"
    setProblems(parsed.success ? {} : Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.slice(0, 3).join("."), issue.message])));
    setMessage(parsed.success ? null : "Please check the highlighted fields.");
    if (!parsed.success) return;
    setIsPending(true);
    const result = await saveIntakeFormAction(input).catch(() => null);
    setIsPending(false);
    if (result?.success) return router.push("/app/intake-forms");
    setMessage(result?.message ?? "Could not reach the server. Check your connection and try again.");
  };

  return (
    <form method="post" noValidate className="space-y-6" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <TextField label="Form name" hint="Patients see this." maxLength={120} autoComplete="off" error={problems.name} value={name} onChange={(event) => setName(event.target.value)} />
      <ol className="space-y-4">
        {questions.map((question, index) => (
          <li key={question.id} className="space-y-4 rounded-2xl border border-line p-4">
            <TextField label={`Question ${index + 1}`} dir="auto" maxLength={300} autoComplete="off" error={problems[`questions.${index}.label`]} value={question.label} onChange={(event) => change(question.id, { label: event.target.value })} />
            <div className="grid items-end gap-4 sm:grid-cols-2">
              <SelectField label="Kind of answer" value={question.type} onChange={(event) => change(question.id, { type: QUESTION_TYPES.find((type) => type === event.target.value) ?? "short" })}>
                {QUESTION_TYPES.map((type) => <option key={type} value={type}>{QUESTION_TYPE_LABELS[type]}</option>)}
              </SelectField>
              <div className="pb-3"><CheckboxField label="Must be answered" checked={question.required} onChange={(event) => change(question.id, { required: event.target.checked })} /></div>
            </div>
            {question.type === "choice" ? <TextAreaField label="Choices, one on each line" error={problems[`questions.${index}.options`]} value={question.choices} onChange={(event) => change(question.id, { choices: event.target.value })} /> : null}
            <div className="flex flex-wrap gap-2">
              {index > 0 ? <Button variant="ghost" onClick={() => moveUp(index)}><ArrowUp aria-hidden="true" />Move up<span className="sr-only"> question {index + 1}</span></Button> : null}
              <Button variant="ghost" onClick={() => setQuestions((current) => current.filter(({ id }) => id !== question.id))}><Trash2 aria-hidden="true" />Remove<span className="sr-only"> question {index + 1}</span></Button>
            </div>
          </li>
        ))}
      </ol>
      {problems.questions ? <p role="alert" className="text-danger-text">{problems.questions}</p> : null}
      <Button variant="outline" disabled={questions.length >= MAX_QUESTIONS} onClick={() => setQuestions((current) => [...current, newQuestion()])}><Plus aria-hidden="true" />Add a question</Button>
      {message ? <Notice tone="danger">{message}</Notice> : null}
      <div><Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save form"}</Button></div>
    </form>
  );
}
