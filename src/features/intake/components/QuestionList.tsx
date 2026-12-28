"use client";

import { ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { MAX_QUESTIONS, QUESTION_TYPE_LABELS, QUESTION_TYPES, type Question } from "@/features/intake/schemas/intakeSchemas";

/** Choices are typed one on each line, and split only when saving. */
export type DraftQuestion = Omit<Question, "options"> & { choices: string };

export const toDraftQuestions = (questions: Question[]): DraftQuestion[] => questions.map(({ options, ...question }) => ({ ...question, choices: options.join("\n") }));

export const fromDraftQuestions = (questions: DraftQuestion[]): Question[] =>
  questions.map(({ choices, ...question }) => ({ ...question, options: question.type === "choice" ? choices.split("\n").map((choice) => choice.trim()).filter(Boolean) : [] }));

interface QuestionListProps {
  questions: DraftQuestion[];
  onChange: (questions: DraftQuestion[]) => void;
  /** Messages by path, for example "questions.0.label". */
  problems: Record<string, string>;
  canRequire: boolean;
}

/** Edits the questions of an intake form or a note template. */
export function QuestionList({ questions, onChange, problems, canRequire }: QuestionListProps): ReactElement {
  const change = (id: string, changes: Partial<DraftQuestion>) => onChange(questions.map((question) => (question.id === id ? { ...question, ...changes } : question)));
  const moveUp = (index: number) => {
    const next = [...questions];
    next.splice(index - 1, 0, ...next.splice(index, 1));
    onChange(next);
  };
  const add = () => onChange([...questions, { id: crypto.randomUUID(), label: "", type: "short", required: false, choices: "" }]);
  return (
    <>
      <ol className="space-y-4">
        {questions.map((question, index) => (
          <li key={question.id} className="space-y-4 rounded-2xl border border-line p-4">
            <TextField label={`Question ${index + 1}`} dir="auto" maxLength={300} autoComplete="off" error={problems[`questions.${index}.label`]} value={question.label} onChange={(event) => change(question.id, { label: event.target.value })} />
            <div className="grid items-end gap-4 sm:grid-cols-2">
              <SelectField label="Kind of answer" value={question.type} onChange={(event) => change(question.id, { type: QUESTION_TYPES.find((type) => type === event.target.value) ?? "short" })}>
                {QUESTION_TYPES.map((type) => <option key={type} value={type}>{QUESTION_TYPE_LABELS[type]}</option>)}
              </SelectField>
              {canRequire ? <div className="pb-3"><CheckboxField label="Must be answered" checked={question.required} onChange={(event) => change(question.id, { required: event.target.checked })} /></div> : null}
            </div>
            {question.type === "choice" ? <TextAreaField label="Choices, one on each line" error={problems[`questions.${index}.options`]} value={question.choices} onChange={(event) => change(question.id, { choices: event.target.value })} /> : null}
            <div className="flex flex-wrap gap-2">
              {index > 0 ? <Button variant="ghost" onClick={() => moveUp(index)}><ArrowUp aria-hidden="true" />Move up<span className="sr-only"> question {index + 1}</span></Button> : null}
              <Button variant="ghost" onClick={() => onChange(questions.filter(({ id }) => id !== question.id))}><Trash2 aria-hidden="true" />Remove<span className="sr-only"> question {index + 1}</span></Button>
            </div>
          </li>
        ))}
      </ol>
      {problems.questions ? <p role="alert" className="text-danger-text">{problems.questions}</p> : null}
      <Button variant="outline" disabled={questions.length >= MAX_QUESTIONS} onClick={add}><Plus aria-hidden="true" />Add a question</Button>
    </>
  );
}
