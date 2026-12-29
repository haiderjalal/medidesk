import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { findProblems, hasProblems, toContent, toDraft } from "@/features/consultations/note";
import { amendNoteSchema, saveNoteSchema } from "@/features/consultations/schemas/consultationSchemas";
import { calculateBmi, describeVitals, readVitals } from "@/features/consultations/vitals";
import { EMPTY_ITEM, isComplete, isMissingName, toItems } from "@/features/prescriptions/items";
import { savePrescriptionSchema } from "@/features/prescriptions/schemas/prescriptionSchemas";
import { DraftSaver } from "@/lib/draftSaver";
import type { ActionResult } from "@/types/action";

const NOTE = { chief_complaint: "", subjective: "", objective: "", assessment: "", plan: "Rest", follow_up: "" };
const id = "7b0d3c9e-6a4f-4d1c-9a52-1f0e8c7b6a50";

describe("vitals", () => {
  it("keeps good values and names the bad ones", () => {
    expect(readVitals({ systolic: "120", diastolic: "80", temperature: "38", pulse: "abc", weight: " 70,5 ", height: "" }))
      .toEqual({ values: { systolic: 120, diastolic: 80, weight: 70.5 }, problems: { temperature: "Enter 80 to 115 °F.", pulse: "Enter a number." } });
    expect(readVitals({ systolic: "80", diastolic: "120" })).toEqual({ values: { systolic: 80 }, problems: { diastolic: expect.stringContaining("below") } });
  });

  it("shows blood pressure together and works out BMI", () => {
    expect(describeVitals({ systolic: 120, diastolic: 80, weight: 70, height: 175 }).map(({ text }) => text)).toEqual(["120/80 mmHg", "70 kg", "175 cm", "22.9"]);
    expect(calculateBmi({ weight: 70 })).toBeNull();
  });
});

describe("notes", () => {
  it("saves what is finished and reports what is not", () => {
    const draft = { note: NOTE, vitals: { pulse: "999", weight: "70" }, diagnoses: [
      { key: "a", description: " Asthma ", code: "", status: "confirmed" as const },
      { key: "b", description: "", code: "J45", status: "provisional" as const },
      { key: "c", description: "", code: "", status: "provisional" as const },
    ], answers: { q1: "Yes" }, procedures: [
      { key: "p", name: " Dressing ", site: "", performed_by: "", outcome: "" },
      { key: "q", name: "", site: "Left hand", performed_by: "", outcome: "" },
      { key: "r", name: "", site: "", performed_by: "", outcome: "" },
    ] };
    expect(toContent(draft)).toEqual({ note: NOTE, vitals: { weight: 70 }, diagnoses: [{ description: "Asthma", code: "", status: "confirmed" }], answers: { q1: "Yes" }, procedures: [{ name: "Dressing", site: "", performed_by: "", outcome: "" }] });
    expect(Object.keys(findProblems(draft).procedures)).toEqual(["q"]);
    expect(Object.keys(findProblems(draft).diagnoses)).toEqual(["b"]);
    expect(hasProblems(findProblems(toDraft(toContent(draft))))).toBe(false);
  });

  it("are checked again on the server", () => {
    const content = { note: { ...NOTE, plan: "Re\u0000st" }, vitals: { pulse: 70 }, diagnoses: [], answers: {}, procedures: [] };
    const base = { clinicId: id, consultationId: id, revision: 1 };
    expect(saveNoteSchema.parse({ ...base, content }).content.note.plan).toBe("Rest");
    expect(saveNoteSchema.safeParse({ ...base, content: { ...content, vitals: { pulse: 5000 } } }).success).toBe(false);
    expect(saveNoteSchema.safeParse({ ...base, content: { ...content, vitals: { mood: 5 } } }).success).toBe(false);
    expect(amendNoteSchema.safeParse({ clinicId: id, consultationId: id, version: 1, content, reason: "  no  " }).success).toBe(false);
  });
});

describe("prescription items", () => {
  const item = { ...EMPTY_ITEM, key: "a", medicine: "Paracetamol", dose: "1 tablet", frequency: "Twice a day" };

  it("ignores empty rows but not a row without a name", () => {
    const empty = { ...EMPTY_ITEM, key: "b" };
    const nameless = { ...empty, dose: "1 tablet" };
    expect(toItems([item, empty])).toEqual([expect.not.objectContaining({ key: "a" })]);
    expect([isMissingName(empty), isMissingName(nameless)]).toEqual([false, true]);
    expect([[item, empty], [item, nameless], [empty], [{ ...item, dose: " " }]].map(isComplete)).toEqual([true, false, false, false]);
  });

  it("refuses more than 30 medicines", () => {
    const save = (count: number) => savePrescriptionSchema.safeParse({ clinicId: id, prescriptionId: id, revision: 1, advice: "", items: Array(count).fill(item) }).success;
    expect([save(30), save(31)]).toEqual([true, false]);
  });
});

describe("autosave", () => {
  type Answer = ActionResult<{ revision: number }>;
  const saved = (revision: number): Answer => ({ success: true, data: { revision } });
  const refused = (code: "DRAFT_CHANGED" | "UNAVAILABLE"): Answer => ({ success: false, code, message: code });
  let save: ReturnType<typeof vi.fn<(value: string, revision: number) => Promise<Answer>>>;
  let saver: DraftSaver<string, { revision: number }>;

  beforeEach(() => {
    vi.useFakeTimers();
    save = vi.fn(async (_value: string, revision: number) => saved(revision + 1));
    saver = new DraftSaver({ value: "", revision: 1, save });
  });
  afterEach(() => { vi.useRealTimers(); });

  it("saves once typing stops", async () => {
    saver.change("a");
    saver.change("ab");
    expect(saver.getState().status).toBe("waiting");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(save.mock.calls).toEqual([["ab", 1]]);
    expect(saver.getState().status).toBe("saved");
  });

  it("never sends two saves at once, and flush waits for the newest text", async () => {
    let answer: (value: Answer) => void = () => undefined;
    save.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    saver.change("first");
    await vi.advanceTimersByTimeAsync(2_000);
    saver.change("second");
    const flushed = saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
    answer(saved(2));
    expect(await flushed).toBe(3);
    expect(save.mock.calls).toEqual([["first", 1], ["second", 2]]);
  });

  it("repeats the same save when its answer was lost, then sends newer text", async () => {
    save.mockRejectedValueOnce(new Error("offline"));
    saver.change("first");
    expect(await saver.flush()).toBeNull();
    expect(saver.getState().status).toBe("failed");
    saver.change("second");
    await vi.advanceTimersByTimeAsync(11_000);
    expect(save.mock.calls).toEqual([["first", 1], ["first", 1], ["second", 2]]);
    expect(saver.getState().status).toBe("saved");
  });

  it("does not keep retrying when another tab changed the draft", async () => {
    save.mockResolvedValue(refused("DRAFT_CHANGED"));
    saver.change("mine");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(saver.getState()).toEqual({ status: "failed", message: "DRAFT_CHANGED" });
  });

  it("sends nothing after the record is finished", async () => {
    saver.change("late");
    saver.finish();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).not.toHaveBeenCalled();
  });
});
