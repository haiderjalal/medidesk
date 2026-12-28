import type { ReactElement } from "react";

import type { Answers, Question } from "@/features/intake/schemas/intakeSchemas";

const YES_NO: Record<string, string> = { yes: "Yes", no: "No" };

export function AnswerList({ questions, answers }: { questions: Question[]; answers: Answers }): ReactElement {
  return (
    <dl className="divide-y divide-line">
      {questions.map(({ id, label, type }) => {
        const answer = answers[id];
        return (
          <div key={id} className="py-3 first:pt-0">
            <dt dir="auto" className="break-words text-muted">{label}</dt>
            <dd dir="auto" className={answer ? "mt-1 font-medium break-words whitespace-pre-wrap" : "mt-1 text-muted"}>{answer ? (type === "yes_no" ? YES_NO[answer] ?? answer : answer) : "Not answered"}</dd>
          </div>
        );
      })}
    </dl>
  );
}
