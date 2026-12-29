import { describe, expect, it } from "vitest";

import { slugify } from "@/features/clinics/slugify";
import { fromDatabaseError } from "@/lib/errors";
import { buildContentSecurityPolicy } from "@/lib/security/contentSecurityPolicy";
import { safeRedirectPath } from "@/lib/security/safeRedirect";

describe("safeRedirectPath", () => {
  it("keeps paths on this site", () => {
    expect(safeRedirectPath("/invite/abc?x=1")).toBe("/invite/abc?x=1");
  });
  it.each(["//evil.test", "/\\evil.test", "https://evil.test", "javascript:alert(1)", "/\n/evil.test", "/\t/evil.test", "/.//evil.test", "/a/..//evil.test", "/%2e//evil.test", "", null])("rejects %j", (value) => {
    expect(safeRedirectPath(value)).toBeNull();
  });
});

describe("fromDatabaseError", () => {
  it("maps stable codes and hides everything else", () => {
    expect(fromDatabaseError({ message: "SLUG_TAKEN", code: "P0001" }).code).toBe("SLUG_TAKEN");
    expect(fromDatabaseError({ message: "permission denied for table x", code: "42501" }).code).toBe("FORBIDDEN");
    const hidden = fromDatabaseError({ message: 'relation "secret" does not exist', code: "42P01" });
    expect(hidden.code).toBe("UNEXPECTED");
    expect(hidden.message).not.toContain("secret");
    expect(fromDatabaseError({ message: "toString" }).code).toBe("UNEXPECTED");
  });
});

describe("content security policy", () => {
  it("allows eval only in development", () => {
    const base = { nonce: "abc", isHttps: true };
    expect(buildContentSecurityPolicy({ ...base, isDevelopment: false })).not.toContain("unsafe-eval");
    expect(buildContentSecurityPolicy({ ...base, isDevelopment: true })).toContain("unsafe-eval");
  });
});

describe("slugify", () => {
  it("produces addresses the database accepts", () => {
    expect(slugify("  Dr. Ayesha's Café & Clinic ")).toBe("dr-ayesha-s-cafe-clinic");
    expect(slugify(`${"a".repeat(59)} b`)).toBe("a".repeat(59));
  });
});
