import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireClinicMembership, requirePageClinic, requirePagePlatformAdmin, requirePageUser, requirePlatformAdmin, requireUser } from "@/lib/auth/guards";

const CLINIC_ID = vi.hoisted(() => "11111111-1111-4111-8111-111111111111");
const session = vi.hoisted(() => ({ signedIn: true, factors: [] as { status: string }[], aal: "aal1", isAdmin: false, error: null as Error | null, order: [] as string[] }));

vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T): T => fn }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: CLINIC_ID }) }) }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(`redirect ${path}`); },
  notFound: () => { throw new Error("not found"); },
}));
vi.mock("@/lib/supabase/server", () => {
  const clinicQuery = { select: () => clinicQuery, eq: () => clinicQuery, maybeSingle: async () => ({ data: { id: CLINIC_ID, name: "Clinic", slug: "clinic", timezone: "Asia/Karachi" }, error: null }) };
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: session.isAdmin ? { user_id: "u" } : null, error: null }) };
  return {
    createUserClient: async () => ({
      auth: {
        getUser: async () => {
          session.order.push("ask auth");
          await new Promise((resolve) => setTimeout(resolve, 5));
          session.order.push("auth answered");
          return { data: { user: session.signedIn && !session.error ? { id: "u", email: "u@example.test", factors: session.factors } : null }, error: session.error };
        },
        getClaims: async () => ({ data: { claims: { aal: session.aal } } }),
      },
      from: (table: string) => (table === "clinics" ? clinicQuery : query),
      rpc: async () => {
        session.order.push("ask database");
        return { data: [{ role_key: "doctor", role_name: "Doctor", is_doctor: true, is_writable: true, permission_keys: [] }], error: null };
      },
    }),
  };
});

beforeEach(() => Object.assign(session, { signedIn: true, factors: [], aal: "aal1", isAdmin: false, error: null, order: [] }));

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

describe("the active clinic", () => {
  it("is looked up while the user is confirmed, once", async () => {
    await expect(requireClinicMembership(CLINIC_ID)).resolves.toMatchObject({ id: CLINIC_ID, userId: "u" });
    expect(session.order).toEqual(["ask auth", "ask database", "auth answered"]);
  });

  it("is never given to someone whose session has ended or who owes a second step", async () => {
    session.signedIn = false;
    await expect(requireClinicMembership(CLINIC_ID)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(requirePageClinic()).rejects.toThrow("redirect /login");
    Object.assign(session, { signedIn: true, factors: [{ status: "verified" }] });
    await expect(requireClinicMembership(CLINIC_ID)).rejects.toMatchObject({ code: "SECOND_STEP_REQUIRED" });
    await expect(requirePageClinic()).rejects.toThrow("redirect /two-step");
  });
});
