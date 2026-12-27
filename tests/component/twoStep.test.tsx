// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { startSetupAction, verifyCodeAction } from "@/features/authentication/actions/twoStep.actions";
import { AuthenticatorSetup } from "@/features/authentication/components/AuthenticatorSetup";
import { CodeForm } from "@/features/authentication/components/CodeForm";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));
vi.mock("@/features/authentication/actions/twoStep.actions", () => ({ startSetupAction: vi.fn(), verifyCodeAction: vi.fn() }));

const FACTOR = "22222222-2222-4222-8222-222222222222";
const BACKUP = "33333333-3333-4333-8333-333333333333";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("setup shows the QR code and key, then confirms with a code", async () => {
  const user = userEvent.setup();
  vi.mocked(startSetupAction).mockResolvedValue({ success: true, data: { factorId: FACTOR, qrCode: "data:image/svg+xml;utf-8,<svg/>", secret: "TESTKEY" } });
  vi.mocked(verifyCodeAction).mockResolvedValue({ success: true, data: { redirectTo: "/account/security?saved=1" } });
  render(<AuthenticatorSetup isFirst />);
  await user.click(screen.getByRole("button", { name: "Set up an authenticator" }));
  expect((await screen.findByAltText<HTMLImageElement>("QR code for your authenticator app")).src).toContain("data:image/svg+xml");
  expect(screen.getByText("TESTKEY")).toBeTruthy();
  await user.type(screen.getByLabelText("6-digit code"), "123 456");
  await user.click(screen.getByRole("button", { name: "Turn on" }));
  await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/account/security?saved=1"));
  expect(verifyCodeAction).toHaveBeenCalledWith(expect.objectContaining({ factorId: FACTOR, code: "123 456" }));
});

it("sign-in rejects malformed codes, shows refusals and can use the backup device", async () => {
  const user = userEvent.setup();
  vi.mocked(verifyCodeAction).mockResolvedValue({ success: false, code: "INVALID_CODE", message: "That code did not work." });
  render(<CodeForm next="/start" submitLabel="Continue" authenticators={[{ id: FACTOR, label: "One" }, { id: BACKUP, label: "Two" }]} />);
  await user.type(screen.getByLabelText("6-digit code"), "12ab");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("Enter the 6-digit code from your app.")).toBeTruthy();
  expect(verifyCodeAction).not.toHaveBeenCalled();
  await user.selectOptions(screen.getByLabelText("Authenticator"), "Two");
  await user.clear(screen.getByLabelText("6-digit code"));
  await user.type(screen.getByLabelText("6-digit code"), "123456");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(await screen.findByText("That code did not work.")).toBeTruthy();
  expect(verifyCodeAction).toHaveBeenCalledWith({ factorId: BACKUP, code: "123456", next: "/start" });
  expect(replace).not.toHaveBeenCalled();
});
