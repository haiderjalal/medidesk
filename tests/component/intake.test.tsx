// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IntakeAnswerForm } from "@/features/intake/components/IntakeAnswerForm";
import { IntakeFormEditor } from "@/features/intake/components/IntakeFormEditor";

const actions = vi.hoisted(() => ({ submitMyIntakeFormAction: vi.fn(), saveIntakeFormAction: vi.fn() }));
vi.mock("@/features/intake/actions/intake.actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const ID = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  actions.submitMyIntakeFormAction.mockReset().mockResolvedValue({ success: true, message: "", data: undefined });
  actions.saveIntakeFormAction.mockReset().mockResolvedValue({ success: true, message: "", data: { formId: ID } });
});

describe("IntakeAnswerForm", () => {
  it("asks for what is missing before sending", async () => {
    const user = userEvent.setup();
    render(<IntakeAnswerForm accountId={ID} responseId={ID} questions={[{ id: "q1", label: "Main problem", type: "short", required: true, options: [] }, { id: "q2", label: "Do you smoke?", type: "yes_no", required: false, options: [] }]} />);
    await user.click(screen.getByRole("button", { name: "Send answers" }));
    expect(screen.getByText("Please answer this question.")).toBeTruthy();
    expect(actions.submitMyIntakeFormAction).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/Main problem/), "Cough");
    await user.selectOptions(screen.getByLabelText(/Do you smoke/), "No");
    await user.click(screen.getByRole("button", { name: "Send answers" }));
    expect(actions.submitMyIntakeFormAction).toHaveBeenCalledWith({ accountId: ID, responseId: ID, answers: { q1: "Cough", q2: "no" } });
  });
});

describe("IntakeFormEditor", () => {
  it("refuses a list with one choice, then saves the choices line by line", async () => {
    const user = userEvent.setup();
    render(<IntakeFormEditor clinicId={ID} formId={null} name="First visit" questions={[{ id: "q1", label: "Blood group", type: "choice", required: false, options: ["A"] }]} />);
    await user.click(screen.getByRole("button", { name: "Save form" }));
    expect(screen.getByText(/at least 2 different choices/)).toBeTruthy();
    await user.type(screen.getByLabelText(/Choices/), "{Enter}B");
    await user.click(screen.getByRole("button", { name: "Save form" }));
    expect(actions.saveIntakeFormAction).toHaveBeenCalledWith(expect.objectContaining({ questions: [expect.objectContaining({ options: ["A", "B"] })] }));
  });
});
