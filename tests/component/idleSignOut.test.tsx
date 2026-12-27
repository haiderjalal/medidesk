// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { IdleSignOut } from "@/components/layout/IdleSignOut";
import { endSessionAction } from "@/features/authentication/actions/auth.actions";

vi.mock("@/features/authentication/actions/auth.actions", () => ({ endSessionAction: vi.fn() }));

const MINUTE = 60_000;
const ping = vi.fn();
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const warning = () => screen.queryByText("Are you still there?");

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vi.mocked(endSessionAction).mockResolvedValue(undefined);
  ping.mockReset().mockResolvedValue({ status: 200 });
  vi.stubGlobal("fetch", ping);
  render(<IdleSignOut />);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("warns at 28 minutes and signs out at 30", async () => {
  await pass(27 * MINUTE);
  expect(warning()).toBeNull();
  await pass(1 * MINUTE + 5000);
  expect(warning()).toBeTruthy();
  expect(endSessionAction).not.toHaveBeenCalled();
  await pass(2 * MINUTE);
  expect(endSessionAction).toHaveBeenCalledTimes(1);
});

it("restarts the clock on input, and tells the server at most once a minute", async () => {
  await pass(20 * MINUTE);
  ping.mockClear();
  fireEvent.keyDown(window, { key: "a" });
  fireEvent.keyDown(window, { key: "b" });
  expect(ping).toHaveBeenCalledTimes(1);
  await pass(20 * MINUTE);
  expect(warning()).toBeNull();
  expect(endSessionAction).not.toHaveBeenCalled();
});

it("needs a deliberate answer once warned", async () => {
  await pass(28 * MINUTE + 5000);
  fireEvent.pointerMove(window);
  await pass(5000);
  expect(warning()).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
  expect(warning()).toBeNull();
  await pass(20 * MINUTE);
  expect(endSessionAction).not.toHaveBeenCalled();
});

it("counts activity in another tab", async () => {
  await pass(28 * MINUTE + 5000);
  localStorage.setItem("medidesk:last-activity", String(Date.now()));
  await pass(5000);
  expect(warning()).toBeNull();
});

it("does not let input revive a session after the computer was asleep", async () => {
  vi.setSystemTime(Date.now() + 60 * MINUTE);
  await act(async () => { fireEvent.pointerDown(window); });
  expect(endSessionAction).toHaveBeenCalledTimes(1);
});
