import { describe, expect, it } from "vitest";

import { documentSchema, identifierSchema, MAX_DOCUMENT_BYTES, registerPatientSchema } from "@/features/patients/schemas/patientSchemas";
import { detectFileType } from "@/features/patients/services/fileType";
import { formatAge, getToday } from "@/lib/dates/format";
import { formatPhone, normalizePhone } from "@/lib/phone";

const ID = "11111111-1111-4111-8111-111111111111";

describe("phone numbers", () => {
  it.each([
    ["0300 1234567", "+923001234567"], ["0300-1234567", "+923001234567"], ["3001234567", "+923001234567"],
    ["923001234567", "+923001234567"], ["+92 300 1234567", "+923001234567"], ["0092 300 1234567", "+923001234567"],
    ["+92 0300 1234567", "+923001234567"], ["021 34567890", "+922134567890"], ["+44 20 7946 0958", "+442079460958"],
  ])("%s becomes %s, and stays the same when sent again", (typed, stored) => {
    expect(normalizePhone(typed)).toBe(stored);
    expect(normalizePhone(stored)).toBe(stored);
  });
  it.each(["", "abc", "12345", "0300 123", "0300 12345678901", "+92 300"])("rejects %s", (typed) => expect(normalizePhone(typed)).toBeNull());
  it("is shown in a readable form", () => {
    expect(formatPhone("+923001234567")).toBe("+92 300 1234567");
    expect(formatPhone("+442079460958")).toBe("+442079460958");
  });
});

describe("ages", () => {
  it.each([
    ["1990-12-28", false, "35 years"], ["1990-12-27", false, "36 years"], ["1966-12-27", true, "about 60 years"],
    ["2026-11-28", false, "0 months"], ["2026-11-27", false, "1 month"], ["2025-01-27", false, "23 months"], ["2024-12-27", false, "2 years"],
  ])("born %s (estimate: %s) is %s on 27 December 2026", (born, isEstimate, age) => expect(formatAge(born, isEstimate, "2026-12-27")).toBe(age));
  it("uses the clinic's date, not the server's", () => {
    const lateEvening = new Date("2026-12-27T20:00:00Z");
    expect(getToday("Asia/Karachi", lateEvening)).toBe("2026-12-28");
    expect(getToday("UTC", lateEvening)).toBe("2026-12-27");
  });
});

describe("input rules", () => {
  const patient = { clinicId: ID, fullName: " Sana ", gender: "female", dateOfBirth: "", dobIsEstimated: false, phone: "0300 1234567", email: "", address: "", city: "", cnic: "35201-1234567-1", confirmDuplicate: false };
  it("normalises a registration, and accepts its own output", () => {
    const parsed = registerPatientSchema.parse(patient);
    expect(parsed).toMatchObject({ fullName: "Sana", phone: "+923001234567", cnic: "3520112345671" });
    expect(registerPatientSchema.parse(parsed)).toEqual(parsed);
  });
  it.each([{ fullName: "" }, { phone: "123" }, { cnic: "123" }, { dateOfBirth: "2999-01-01" }, { dateOfBirth: "1800-01-01" }, { dateOfBirth: "2026-02-30" }, { gender: "x" }])("rejects %o", (change) => {
    expect(registerPatientSchema.safeParse({ ...patient, ...change }).success).toBe(false);
  });
  it("checks an ID number against its type", () => {
    const check = (type: string, value: string) => identifierSchema.safeParse({ clinicId: ID, patientId: ID, type, value }).success;
    expect([check("cnic", "35201-1234567-1"), check("cnic", "AB12345"), check("passport", "ab 12345"), check("passport", "a;b")]).toEqual([true, false, true, false]);
  });
});

describe("documents", () => {
  it("are identified by content, not by name", () => {
    const bytes = (...values: number[]) => new Uint8Array([...values, ...Array<number>(12).fill(0)]);
    expect(detectFileType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(detectFileType(bytes(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectFileType(new TextEncoder().encode("RIFF0000WEBP"))).toBe("image/webp");
    expect(detectFileType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectFileType(bytes(0x4d, 0x5a))).toBeNull();
    expect(detectFileType(new Uint8Array())).toBeNull();
  });
  it("must exist and fit the limit", () => {
    const check = (file: unknown) => documentSchema.safeParse({ clinicId: ID, patientId: ID, title: "Report", category: "other", file }).success;
    expect([check(new File(["x"], "a.pdf")), check(new File([], "a.pdf")), check("a.pdf"), check(new File([new Uint8Array(MAX_DOCUMENT_BYTES + 1)], "a.pdf"))]).toEqual([true, false, false, false]);
  });
});
