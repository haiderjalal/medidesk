import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeAppointmentEmail } from "@/features/notifications/appointmentEmail";
import { dispatchNotifications } from "@/features/notifications/services/dispatch.service";
import { sendEmail, toDisplayName, type Email } from "@/lib/email/resend";

const outbox = vi.hoisted(() => ({ claimNotifications: vi.fn(), finishNotification: vi.fn(), queueReminders: vi.fn() }));
vi.mock("@/features/notifications/repositories/outbox.repository", () => outbox);

const EMAIL: Email = { to: "a@example.test", fromName: "Test Clinic", replyTo: null, subject: "Hi", text: "Hi", html: "<p>Hi</p>", idempotencyKey: "appointment/1" };
const message = (id: string) => ({ id, kind: "confirmed", starts_at: "2027-01-05T07:00:00Z", timezone: "Asia/Karachi", email: "a@example.test", clinic_name: "Test Clinic", clinic_email: "desk@example.test", clinic_slug: "test-clinic", has_portal: false });
const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number, body: object = {}) => fetchMock.mockImplementation(async () => Response.json(body, { status }));
const sentBody = () => JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)) as Record<string, unknown>;

beforeEach(() => {
  for (const [name, value] of Object.entries({ RESEND_API_KEY: "test-key", EMAIL_FROM: "no-reply@example.test", SITE_URL: "https://clinic.example", SUPABASE_URL: "https://db.example", SUPABASE_PUBLISHABLE_KEY: "x", SUPABASE_SECRET_KEY: "x" })) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  outbox.claimNotifications.mockReset().mockResolvedValue([]);
  outbox.finishNotification.mockReset().mockResolvedValue(undefined);
  fetchMock.mockReset();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the message", () => {
  it("gives the clinic's local time, a link and nothing else", () => {
    const { subject, text } = writeAppointmentEmail({ kind: "moved", startsAt: "2027-01-05T07:00:00Z", timezone: "Asia/Karachi", clinicName: "Test Clinic", link: "https://clinic.example/portal" });
    expect(subject).toBe("New appointment time at Test Clinic");
    expect(text).toMatch(/Tuesday.*5 January 2027, 12:00/);
    expect(text).toContain("https://clinic.example/portal");
  });

  it("escapes the clinic's name", () => {
    expect(writeAppointmentEmail({ kind: "reminder", startsAt: "2027-01-05T07:00:00Z", timezone: "Asia/Karachi", clinicName: `<img src=x onerror="a">`, link: null }).html).not.toContain("<img");
    expect(toDisplayName('Evil" <evil@example.test>\r\nBcc: x')).toBe("Evil evil example.test Bcc x");
  });
});

describe("Resend", () => {
  it("gets a key that stops duplicates", async () => {
    answer(200, { id: "1" });
    expect(await sendEmail({ ...EMAIL, replyTo: "desk@example.test" })).toEqual({ sent: true });
    expect(new Headers(fetchMock.mock.calls[0]![1]!.headers).get("Idempotency-Key")).toBe("appointment/1");
    expect(sentBody()).toMatchObject({ from: '"Test Clinic" <no-reply@example.test>', to: ["a@example.test"], reply_to: "desk@example.test" });
  });

  it.each([
    [422, { name: "validation_error" }, { errorCode: "validation_error", canRetry: false, affectsAll: false }],
    [409, { name: "invalid_idempotent_request" }, { errorCode: "invalid_idempotent_request", canRetry: false, affectsAll: false }],
    [429, { name: "daily_quota_exceeded" }, { errorCode: "daily_quota_exceeded", canRetry: true, affectsAll: true }],
    [500, { name: "a@example.test is bad" }, { errorCode: "http_500", canRetry: true, affectsAll: false }],
  ])("status %i", async (status, body, expected) => {
    answer(status, body);
    expect(await sendEmail(EMAIL)).toEqual({ sent: false, ...expected });
  });

  it("is never called without its settings", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await sendEmail(EMAIL)).toMatchObject({ sent: false, errorCode: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("sending what is due", () => {
  it("records each result, and links to the public page", async () => {
    answer(200);
    outbox.claimNotifications.mockResolvedValueOnce([message("1"), message("2")]);
    expect(await dispatchNotifications({ limit: 10, timeMs: 1000 })).toBe(2);
    expect(outbox.finishNotification.mock.calls).toEqual([["1", null, true], ["2", null, true]]);
    expect(sentBody().text).toContain("https://clinic.example/clinics/test-clinic");
  });

  it("stops when every other message would fail too", async () => {
    answer(429, { name: "daily_quota_exceeded" });
    outbox.claimNotifications.mockResolvedValue([message("1")]);
    expect(await dispatchNotifications({ limit: 10, timeMs: 1000 })).toBe(0);
    expect(outbox.claimNotifications).toHaveBeenCalledTimes(1);
    expect(outbox.finishNotification).toHaveBeenCalledWith("1", "daily_quota_exceeded", true);
  });
});

describe("the daily job", () => {
  it("answers only to the secret", async () => {
    const { GET } = await import("@/app/api/cron/notifications/route");
    const call = async (header?: string) => (await GET(new Request("https://clinic.example/api/cron/notifications", { headers: header ? { authorization: header } : {} }))).status;
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.stubEnv("CRON_SECRET", "");
    expect(await call("Bearer ")).toBe(401);
    vi.stubEnv("CRON_SECRET", "a-long-enough-secret");
    expect(await call()).toBe(401);
    expect(await call("Bearer wrong")).toBe(401);
    outbox.queueReminders.mockResolvedValue(0);
    expect(await call("Bearer a-long-enough-secret")).toBe(200);
  });
});
