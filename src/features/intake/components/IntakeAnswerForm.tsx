"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { submitMyIntakeFormAction } from "@/features/intake/actions/intake.actions";
import { QuestionFields } from "@/features/intake/components/QuestionFields";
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
      <QuestionFields questions={questions} answers={answers} problems={problems} marksOptional onAnswer={(id, answer) => setAnswers((current) => ({ ...current, [id]: answer }))} />
      {Object.keys(problems).length > 0 ? <Notice tone="danger">Please check the highlighted questions.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <p className="text-muted">You cannot change your answers after sending them.</p>
      <Button type="submit" disabled={isPending}>{isPending ? "Sending…" : "Send answers"}</Button>
    </form>
  );
}
