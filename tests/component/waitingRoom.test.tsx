// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { ClinicSkeleton, PatientTabSkeleton } from "@/components/shared/ClinicSkeleton";
import { Pagination } from "@/components/shared/Pagination";
import { updateQueueEntryAction } from "@/features/appointments/actions/appointment.actions";
import { DoctorQueue, type QueueItem } from "@/features/appointments/components/DoctorQueue";
import type { ActionResult } from "@/types/action";

const route = vi.hoisted(() => ({ path: "/app" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => route.path }));
vi.mock("@/features/appointments/actions/appointment.actions", () => ({ updateQueueEntryAction: vi.fn() }));

const item = (token: number, more: Partial<QueueItem> = {}): QueueItem => ({ id: `id-${token}`, token, isUrgent: false, status: "waiting", name: `Sample ${token}`, detail: "Walk-in", href: null, patientId: null, appointmentId: null, ...more });
const items = [item(1), item(2), item(3, { isUrgent: true })];
const order = () => within(screen.getAllByRole("list")[0]!).getAllByRole("listitem").map((row) => /Sample \d/.exec(row.textContent ?? "")![0]);

/** Holds the server's answer back until the test gives it. */
function holdAnswer(): (result: ActionResult) => Promise<void> {
  let answer: (result: ActionResult) => void;
  vi.mocked(updateQueueEntryAction).mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  return (result) => act(async () => answer(result));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("shows a step at once and undoes it if the server refuses", async () => {
  const answer = holdAnswer();
  render(<DoctorQueue clinicId="c" doctorName="Dr Sample" items={items} canManage />);
  expect(order()).toEqual(["Sample 3", "Sample 1", "Sample 2"]);

  await userEvent.click(screen.getByRole("button", { name: "Call: Sample 2" }));
  expect(order()).toEqual(["Sample 2", "Sample 3", "Sample 1"]);
  // The next step appears where the last one was, so a double click must not take it.
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Start: Sample 2" }).disabled).toBe(true);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Call: Sample 1" }).disabled).toBe(false);

  await answer({ success: false, code: "FORBIDDEN", message: "You do not have permission to do this." });
  expect(order()).toEqual(["Sample 3", "Sample 1", "Sample 2"]);
  expect(screen.getByRole("alert").textContent).toBe("Sample 2 was not updated. You do not have permission to do this.");
});

it("keeps the step once the server's own list arrives", async () => {
  const answer = holdAnswer();
  const { rerender } = render(<DoctorQueue clinicId="c" doctorName="Dr Sample" items={items} canManage />);
  await userEvent.click(screen.getByRole("button", { name: "Left: Sample 1" }));
  expect(updateQueueEntryAction).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Yes, they left" }));
  expect(updateQueueEntryAction).toHaveBeenCalledWith({ clinicId: "c", entryId: "id-1", status: "left" });
  expect(order()).toEqual(["Sample 3", "Sample 2"]);

  rerender(<DoctorQueue clinicId="c" doctorName="Dr Sample" items={[item(1, { status: "left" }), items[1]!, items[2]!]} canManage />);
  await answer({ success: true, data: undefined });
  expect(order()).toEqual(["Sample 3", "Sample 2"]);
  expect(screen.queryByRole("alert")).toBeNull();
});

it("keeps other settings in the links to other pages", () => {
  render(<Pagination basePath="/documents" params={{ show: "archived" }} page={2} pageSize={20} total={60} />);
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/documents?show=archived&page=1", "/documents?show=archived&page=3"]);
});

it.each(["", "/dashboard", "/appointments", "/appointments/new", "/appointments/1", "/calendar", "/waiting-room", "/patients", "/patients/1", "/patients/1/edit", "/patients/1/documents", "/settings", "/settings/roles", "/staff/1"])("has an outline for /app%s", (path) => {
  route.path = `/app${path}`;
  render(<><ClinicSkeleton /><PatientTabSkeleton /></>);
  expect(screen.getAllByRole("status")).toHaveLength(2);
});
