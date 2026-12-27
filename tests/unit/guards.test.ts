import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requirePagePlatformAdmin, requirePageUser, requirePlatformAdmin, requireUser } from "@/lib/auth/guards";

const session = vi.hoisted(() => ({ signedIn: true, factors: [] as { status: string }[], aal: "aal1", isAdmin: false, error: null as Error | null }));

vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T): T => fn }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(`redirect ${path}`); },
  notFound: () => { throw new Error("not found"); },
}));
vi.mock("@/lib/supabase/server", () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: session.isAdmin ? { user_id: "u" } : null, error: null }) };
  return {
    createUserClient: async () => ({
      auth: {
        getUser: async () => ({ data: { user: session.signedIn && !session.error ? { id: "u", email: "u@example.test", factors: session.factors } : null }, error: session.error }),
        getClaims: async () => ({ data: { claims: { aal: session.aal } } }),
      },
      from: () => query,
    }),
  };
});

beforeEach(() => Object.assign(session, { signedIn: true, factors: [], aal: "aal1", isAdmin: false, error: null }));

describe("second sign-in step", () => {
  it("is not asked of people without an authenticator", async () => {
    session.factors = [{ status: "unverified" }];
    await expect(requireUser()).resolves.toMatchObject({ id: "u" });
    await expect(requirePageUser()).resolves.toMatchObject({ id: "u" });
  });

  it("blocks actions and redirects pages until it is done", async () => {
    session.factors = [{ status: "verified" }];
    await expect(requireUser()).rejects.toMatchObject({ code: "SECOND_STEP_REQUIRED" });
    await expect(requirePageUser("/invite/x")).rejects.toThrow("redirect /two-step?next=%2Finvite%2Fx");
    session.aal = "aal2";
    await expect(requireUser()).resolves.toMatchObject({ isSecondStepDone: true });
  });

  it("is always required of platform admins", async () => {
    session.isAdmin = true;
    await expect(requirePlatformAdmin()).rejects.toMatchObject({ code: "SECOND_STEP_REQUIRED" });
    await expect(requirePagePlatformAdmin()).rejects.toThrow("redirect /account/security?required=1");
    session.factors = [{ status: "verified" }];
    session.aal = "aal2";
    await expect(requirePlatformAdmin()).resolves.toMatchObject({ id: "u" });
    session.isAdmin = false;
    await expect(requirePagePlatformAdmin()).rejects.toThrow("not found");
  });

  it("still requires signing in first", async () => {
    session.signedIn = false;
    await expect(requireUser()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(requirePageUser()).rejects.toThrow("redirect /login");
  });
});

it("does not treat an outage as being signed out", async () => {
  session.error = new AuthRetryableFetchError("no answer", 0);
  await expect(requireUser()).rejects.toMatchObject({ code: "UNAVAILABLE" });
  await expect(requirePageUser()).rejects.toMatchObject({ code: "UNAVAILABLE" });
});
