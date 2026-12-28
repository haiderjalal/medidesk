"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { saveIntakeFormAction } from "@/features/intake/actions/intake.actions";
import { fromDraftQuestions, QuestionList, toDraftQuestions } from "@/features/intake/components/QuestionList";
import { saveFormSchema, type Question } from "@/features/intake/schemas/intakeSchemas";

interface IntakeFormEditorProps {
  clinicId: string;
  formId: string | null;
  name: string;
  questions: Question[];
}

export function IntakeFormEditor({ clinicId, formId, name: initialName, questions: initial }: IntakeFormEditorProps): ReactElement {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [questions, setQuestions] = useState(() => toDraftQuestions(initial));
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const save = async () => {
    const input = { clinicId, formId, name, questions: fromDraftQuestions(questions) };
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
      <QuestionList questions={questions} onChange={setQuestions} problems={problems} canRequire />
      {message ? <Notice tone="danger">{message}</Notice> : null}
      <div><Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save form"}</Button></div>
    </form>
  );
}
