"use client";

import type { ReactElement } from "react";

import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { MAX_ANSWER, type Answers, type Question } from "@/features/intake/schemas/intakeSchemas";

interface QuestionFieldsProps {
  questions: Question[];
  answers: Answers;
  problems?: Record<string, string>;
  /** Says which answers may be left out. Not needed when all of them may. */
  marksOptional?: boolean;
  onAnswer: (id: string, answer: string) => void;
}

export function QuestionFields({ questions, answers, problems = {}, marksOptional = false, onAnswer }: QuestionFieldsProps): ReactElement {
  return (
    <>
      {questions.map(({ id, label, type, required, options }) => {
        const field = {
          label: required || !marksOptional ? label : `${label} (optional)`, required, error: problems[id], value: answers[id] ?? "",
          onChange: (event: { target: { value: string } }) => onAnswer(id, event.target.value),
        };
        if (type === "short") return <TextField key={id} dir="auto" maxLength={MAX_ANSWER.short} autoComplete="off" {...field} />;
        if (type === "long") return <TextAreaField key={id} maxLength={MAX_ANSWER.long} {...field} />;
        const choices = type === "yes_no" ? [["yes", "Yes"], ["no", "No"]] as const : options.map((option) => [option, option] as const);
        return <SelectField key={id} {...field}><option value="">Choose one</option>{choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</SelectField>;
      })}
    </>
  );
}
