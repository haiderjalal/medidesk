import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const abortSignal = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: () => ({ abortSignal }) }) }));

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    abortSignal.mockReset();
  });
  const get = async () => (await import("@/app/api/health/route")).GET();

  it("answers 200 when the database does", async () => {
    abortSignal.mockResolvedValue({ data: true, error: null });
    const response = await get();
    expect([response.status, await response.json()]).toEqual([200, { success: true, data: { status: "ok" } }]);
  });

  it.each([
    ["refuses", () => abortSignal.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "secret detail" } })],
    ["is unreachable", () => abortSignal.mockRejectedValue(new Error("secret detail"))],
  ])("answers 503 without details when the database %s", async (_case, arrange) => {
    arrange();
    const response = await get();
    expect([response.status, await response.json()]).toEqual([503, { success: false, data: { status: "unavailable" } }]);
  });

  it("asks the database at most once in 15 seconds", async () => {
    abortSignal.mockResolvedValue({ data: true, error: null });
    await get();
    await get();
    expect(abortSignal).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(15_001);
    await get();
    expect(abortSignal).toHaveBeenCalledTimes(2);
  });
});
