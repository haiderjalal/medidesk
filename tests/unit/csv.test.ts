import { describe, expect, it } from "vitest";

import { toCsv } from "@/lib/csv";

describe("toCsv", () => {
  it("quotes only what needs it", () => {
    expect(toCsv([["a", 'say "hi"', "x,y", "one\ntwo", null, true, 5]])).toBe('a,"say ""hi""","x,y","one\ntwo",,yes,5\r\n');
  });
  it.each(["=1+1", "@SUM(A1)", "+cmd|' /C calc'!A0", "-2+3", "\t=1", "+1-HYPERLINK(1)"])("disarms the formula %j", (text) => {
    expect(toCsv([[text]])).toMatch(/^"?'/);
  });
  it.each(["+923001234567", "-100.00", "+92 300 1234567", "نور"])("leaves %j as it is", (text) => {
    expect(toCsv([[text]])).toBe(`${text}\r\n`);
  });
});
