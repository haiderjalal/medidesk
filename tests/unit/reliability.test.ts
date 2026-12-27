import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fromDatabaseError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { describeSupabaseCall } from "@/lib/observability/describeSupabaseCall";
import { privateSpans } from "@/lib/observability/privateSpans";
import { readPage, toRange } from "@/lib/paging";
import { supabaseFetch } from "@/lib/supabase/fetch";

const ID = "11111111-1111-4111-8111-111111111111";
const query = () => createClient("https://example.test", "key", { global: { fetch: supabaseFetch } }).from("patients").select("id").eq("id", ID);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("calls to Supabase", () => {
  it("stop waiting after the time limit, without repeating the wait", async () => {
    vi.spyOn(console, "error").mockReturnValue(undefined);
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort(new DOMException("", "TimeoutError")));
    const send = vi.fn((_url: unknown, init?: RequestInit) => (init!.signal!.aborted ? Promise.reject(init!.signal!.reason) : Promise.resolve(new Response("[]"))));
    vi.stubGlobal("fetch", send);
    const { error } = await query();
    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(fromDatabaseError(error!)).toMatchObject({ code: "UNAVAILABLE" });
  });

  it("report a lost connection as unavailable and keep the address out of the log", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue(undefined);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const { error } = await query().retry(false);
    expect(fromDatabaseError(error!)).toMatchObject({ code: "UNAVAILABLE" });
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls[0]![0])).toContain("rest/patients");
    expect(String(log.mock.calls[0]![0])).not.toContain(ID);
  });

  it("still pass on ordinary database errors", () => {
    expect(fromDatabaseError({ message: "PATIENT_NOT_FOUND" }).code).toBe("PATIENT_NOT_FOUND");
    expect(fromDatabaseError({ message: "relation does not exist" }).code).toBe("UNEXPECTED");
  });

  it("are described without IDs, filters or file names", () => {
    expect(describeSupabaseCall(`https://x.test/rest/v1/patients?id=eq.${ID}`)).toBe("rest/patients");
    expect(describeSupabaseCall("https://x.test/rest/v1/rpc/search_patients")).toBe("rest/rpc/search_patients");
    expect(describeSupabaseCall(`https://x.test/storage/v1/object/patient-documents/${ID}/${ID}`)).toBe("storage/object/patient-documents/:id/:id");
  });
});

describe("traces", () => {
  const makeSpan = (attributes: Record<string, unknown>, name = `GET /app/patients/${ID}`) => ({
    name, attributes, events: [{ name: "exception", attributes: { "exception.message": "Ayesha Khan" } }], links: [], duration: [1, 5e8], status: { code: 2, message: "Ayesha Khan" },
  });
  const end = (span: ReturnType<typeof makeSpan>) => privateSpans.onEnd(span as unknown as Parameters<typeof privateSpans.onEnd>[0]);

  it("lose addresses, IDs and error text before anything is exported", () => {
    const info = vi.spyOn(logger, "info").mockReturnValue(undefined);
    const span = makeSpan({ "http.target": `/invite/secret-token?patient=${ID}`, "http.method": "GET", "next.route": "/app/patients/[patientId]", "next.span_type": "BaseServer.handleRequest", "http.status_code": 200, "next.span_name": ID });
    end(span);
    expect(JSON.stringify(span)).not.toMatch(/secret-token|Ayesha|1111/);
    expect(span.name).toBe("GET /app/patients/[patientId]");
    expect(info).toHaveBeenCalledExactlyOnceWith("request_timed", { stage: "page", method: "GET", route: "/app/patients/[patientId]", status: 200, durationMs: 1500 });
  });

  it("do not log every internal step", () => {
    const info = vi.spyOn(logger, "info").mockReturnValue(undefined);
    end(makeSpan({ "next.span_type": "AppRender.getBodyResult" }));
    expect(info).not.toHaveBeenCalled();
  });
});

describe("pages of a list", () => {
  const parse = (rows: unknown) => rows as number[];
  it("ask for the right rows", () => {
    expect(toRange({ page: 1, pageSize: 20 })).toEqual([0, 19]);
    expect(toRange({ page: 3, pageSize: 20 })).toEqual([40, 59]);
  });
  it("are empty past the end, but never hide a real error", () => {
    const error = { code: "PGRST103", message: "range" } as never;
    expect(readPage({ data: null, error, count: null }, parse)).toEqual({ items: [], total: 0 });
    expect(readPage({ data: [1], error: null, count: 41 }, parse)).toEqual({ items: [1], total: 41 });
    expect(() => readPage({ data: null, error: { code: "42501", message: "denied" } as never, count: null }, parse)).toThrow("permission");
  });
});
