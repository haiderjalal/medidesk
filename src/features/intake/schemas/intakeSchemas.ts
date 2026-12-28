import { z } from "zod";

export const QUESTION_TYPES = ["short", "long", "yes_no", "choice"] as const;
export const QUESTION_TYPE_LABELS: Record<(typeof QUESTION_TYPES)[number], string> = { short: "Short text", long: "Long text", yes_no: "Yes or no", choice: "One of a list" };
export const MAX_QUESTIONS = 40;
export const MAX_ANSWER = { short: 200, long: 2000, yes_no: 3, choice: 120 } as const;

export const questionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  label: z.string().trim().min(2, "Write the question.").max(300, "Use at most 300 characters."),
  type: z.enum(QUESTION_TYPES),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(120, "Use at most 120 characters for each choice.")).max(20, "Use at most 20 choices."),
}).refine(({ type, options }) => type !== "choice" || new Set(options).size >= 2, { path: ["options"], message: "Write at least 2 different choices, one on each line." });
export type Question = z.output<typeof questionSchema>;

export const answersSchema = z.record(z.string().max(40), z.string().max(2000));
export type Answers = z.output<typeof answersSchema>;

export const saveFormSchema = z.object({
  clinicId: z.uuid(),
  formId: z.uuid().nullable(),
  name: z.string().trim().min(2, "Please enter a name.").max(120, "Use at most 120 characters."),
  questions: z.array(questionSchema).min(1, "Add at least one question.").max(MAX_QUESTIONS),
});
export type SaveFormInput = z.output<typeof saveFormSchema>;

export const formActiveSchema = z.object({ clinicId: z.uuid(), formId: z.uuid(), active: z.boolean() });
export const sendFormSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid(), formId: z.uuid() });
export const staffResponseSchema = z.object({ clinicId: z.uuid(), responseId: z.uuid() });
export const submitFormSchema = z.object({ accountId: z.uuid(), responseId: z.uuid(), answers: answersSchema });

/** Messages by question ID. The database checks the same rules again. */
export function checkAnswers(questions: Question[], answers: Answers): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const { id, type, required } of questions) {
    const answer = answers[id]?.trim() ?? "";
    if (!answer && required) problems[id] = "Please answer this question.";
    else if (answer.length > MAX_ANSWER[type]) problems[id] = `Use at most ${MAX_ANSWER[type]} characters.`;
  }
  return problems;
}
