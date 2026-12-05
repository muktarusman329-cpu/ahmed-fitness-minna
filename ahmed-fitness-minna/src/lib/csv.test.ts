import { describe, expect, it } from "vitest";
import type { LeadEntry } from "@/lib/mongodb";
import { escapeCsvCell, LEAD_CSV_HEADERS, leadsToCsv } from "./csv";

describe("escapeCsvCell", () => {
  it("quotes plain values", () => {
    expect(escapeCsvCell("Ada")).toBe('"Ada"');
    expect(escapeCsvCell(42)).toBe('"42"');
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(undefined)).toBe('""');
  });

  it("doubles embedded quotes", () => {
    expect(escapeCsvCell('Ada said "hello"')).toBe('"Ada said ""hello"""');
  });

  it.each([
    ["=HYPERLINK(\"https://evil\")", "'=HYPERLINK(\"https://evil\")"],
    ["+2348012345678", "'+2348012345678"],
    ["-2+3", "'-2+3"],
    ["@SUM(A1:A2)", "'@SUM(A1:A2)"],
    ["  =1+1", "'  =1+1"],
    ["\t=1+1", "'\t=1+1"],
    ["\r=1+1", "'\r=1+1"],
  ])("guards formula-like value %j", (input, guarded) => {
    expect(escapeCsvCell(input)).toBe(`"${guarded.replace(/"/g, '""')}"`);
  });

  it("leaves normal prose alone", () => {
    expect(escapeCsvCell("I train at 6pm.")).toBe('"I train at 6pm."');
  });
});

describe("leadsToCsv", () => {
  const createdAt = new Date("2026-03-04T05:06:07.000Z");

  it("writes headers and ISO timestamps with CRLF line endings", () => {
    const rows: LeadEntry[] = [
      {
        name: "Ada Okafor",
        phone: "+2348012345678",
        email: "ada@example.com",
        interest: "premium",
        message: "Evenings please",
        createdAt,
      },
    ];
    const csv = leadsToCsv(rows);
    const lines = csv.split("\r\n");

    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(LEAD_CSV_HEADERS.map((header) => `"${header}"`).join(","));
    expect(lines[1]).toBe(
      '"2026-03-04T05:06:07.000Z","Ada Okafor","\'+2348012345678","ada@example.com","premium"',
    );
    expect(csv).not.toContain("Evenings please");
    expect(csv).not.toContain("message");
  });

  it("leaves optional fields empty and escapes unsafe names", () => {
    const rows: LeadEntry[] = [
      {
        name: '=HYPERLINK("https://evil")',
        phone: "+2348012345678",
        interest: "basic",
        createdAt,
      },
    ];
    const csv = leadsToCsv(rows);

    expect(csv).toContain('"\'=HYPERLINK(""https://evil"")"');
    expect(csv.split("\r\n")[1]).toMatch(/"basic"$/);
  });
});
