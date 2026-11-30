import type { LeadEntry } from "@/lib/mongodb";

/**
 * Spreadsheet apps treat a cell beginning with =, +, -, @, tab or carriage
 * return as a formula. Prefix an apostrophe so exported leads cannot run
 * anything when the file is opened.
 */
export function escapeCsvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  const guarded = /^[\t\r]|^[=+\-@]/.test(text) || /^\s+[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export const LEAD_CSV_HEADERS = [
  "created_at",
  "name",
  "phone",
  "email",
  "interest",
  "message",
] as const;

export function leadsToCsv(leads: LeadEntry[]): string {
  const rows = leads.map((lead) =>
    [
      lead.createdAt instanceof Date ? lead.createdAt.toISOString() : lead.createdAt,
      lead.name,
      lead.phone,
      lead.email ?? "",
      lead.interest,
      lead.message ?? "",
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  return [LEAD_CSV_HEADERS.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}
