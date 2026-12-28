"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { submitMyIntakeFormAction } from "@/features/intake/actions/intake.actions";
import { checkAnswers, type Answers, type Question } from "@/features/intake/schemas/intakeSchemas";
import { useActionRunner } from "@/hooks/useActionRunner";

interface IntakeAnswerFormProps {
  accountId: string;
  responseId: string;
  questions: Question[];
}

export function IntakeAnswerForm({ accountId, responseId, questions }: IntakeAnswerFormProps): ReactElement {
  const [answers, setAnswers] = useState<Answers>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const { run, isPending, error } = useActionRunner();
  const submit = () => {
    const found = checkAnswers(questions, answers);
    setProblems(found);
    if (Object.keys(found).length === 0) run(() => submitMyIntakeFormAction({ accountId, responseId, answers }));
  };
  return (
    <form method="post" noValidate className="space-y-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {questions.map(({ id, label, type, required, options }) => {
        const field = {
          label: required ? label : `${label} (optional)`, required, error: problems[id], value: answers[id] ?? "",
          onChange: (event: { target: { value: string } }) => setAnswers((current) => ({ ...current, [id]: event.target.value })),
        };
        if (type === "short") return <TextField key={id} dir="auto" maxLength={200} autoComplete="off" {...field} />;
        if (type === "long") return <TextAreaField key={id} maxLength={2000} {...field} />;
        const choices = type === "yes_no" ? [["yes", "Yes"], ["no", "No"]] as const : options.map((option) => [option, option] as const);
        return <SelectField key={id} {...field}><option value="">Choose one</option>{choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</SelectField>;
      })}
      {Object.keys(problems).length > 0 ? <Notice tone="danger">Please check the highlighted questions.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <p className="text-muted">You cannot change your answers after sending them.</p>
      <Button type="submit" disabled={isPending}>{isPending ? "Sending…" : "Send answers"}</Button>
    </form>
  );
}
