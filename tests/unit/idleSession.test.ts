import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SERVER_IDLE_LIMIT_MS } from "@/config/session";
import { describeDevice } from "@/features/authentication/describeDevice";
import { ACTIVITY_COOKIE, isSessionIdle } from "@/lib/auth/activity";
import { proxy } from "@/proxy";

const auth = vi.hoisted(() => ({ user: { id: "u" } as { id: string } | null, signOut: vi.fn() }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims: async () => ({ data: auth.user && { claims: { sub: auth.user.id } }, error: null }), signOut: auth.signOut } }),
}));

beforeEach(() => {
  auth.user = { id: "u" };
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  vi.stubEnv("SITE_URL", "http://localhost:3000");
  vi.stubEnv("SUPABASE_URL", "http://localhost:9");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "x");
  vi.stubEnv("SUPABASE_SECRET_KEY", "x");
});

const visit = (path: string, activity?: number) =>
  proxy(new NextRequest(`http://localhost:3000${path}`, {
    headers: { cookie: `sb-test-auth-token=abc${activity === undefined ? "" : `; ${ACTIVITY_COOKIE}=${activity}`}` },
  }));

describe("isSessionIdle", () => {
  it("measures from the last activity and fails safe", () => {
    const now = Date.now();
    expect(isSessionIdle(String(now - SERVER_IDLE_LIMIT_MS + 1000), now)).toBe(false);
    expect(isSessionIdle(String(now - SERVER_IDLE_LIMIT_MS - 1), now)).toBe(true);
    for (const value of [undefined, "", "abc", "9999999999999"]) expect(isSessionIdle(value, now), String(value)).toBe(true);
  });
});

describe("proxy", () => {
  it("lets an active session through without extending it", async () => {
    const response = await visit("/app/dashboard", Date.now() - 60_000);
    expect(response.headers.get("location")).toBeNull();
    expect(response.cookies.get(ACTIVITY_COOKIE)).toBeUndefined();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it.each([["idle", Date.now() - SERVER_IDLE_LIMIT_MS - 5000], ["missing", undefined]])("ends the session when activity is %s", async (_name, activity) => {
    const response = await visit("/app/dashboard", activity);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login?reason=idle");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(response.cookies.get("sb-test-auth-token")).toMatchObject({ value: "", maxAge: 0 });
  });

  it("clears cookies on public pages too, and leaves signed-out visitors alone", async () => {
    const response = await visit("/login");
    expect(response.headers.get("location")).toBeNull();
    expect(response.cookies.get("sb-test-auth-token")).toMatchObject({ value: "" });
    auth.user = null;
    expect((await visit("/app/dashboard")).headers.get("location")).toContain("/login?next=");
  });
});

describe("describeDevice", () => {
  it("names common browsers", () => {
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0")).toBe("Edge on Windows");
    expect(describeDevice("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36")).toBe("Chrome on Android");
    expect(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1 Version/18.0 Mobile Safari/604.1")).toBe("Safari on iPhone or iPad");
    expect(describeDevice(null)).toBe("Unknown device");
  });
});
