import { licenseLooksRestrictedForCommercialUse } from "./licenses";

export const MANUAL_COLUMNS = [
  "slot",
  "file",
  "source_page_url",
  "photographer",
  "license_name",
  "license_url",
] as const;

export type ManualColumn = (typeof MANUAL_COLUMNS)[number];

export type CsvRecord = { line: number; values: string[] };
export type CsvTable = { header: string[]; rows: CsvRecord[] };

export type ManualSourceRow = {
  row: number;
  slot: string;
  file: string;
  sourcePageUrl: string;
  photographer: string;
  licenseName: string;
  licenseUrl: string;
};

export type ManualFileRef = { relative: string };
export type ManualMatch = { row: ManualSourceRow; file: ManualFileRef };

export class ManualSourceError extends Error {
  readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super([message, ...issues.map((issue) => `  - ${issue}`)].join("\n"));
    this.name = "ManualSourceError";
    this.issues = issues;
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeManualPath(value: string): string {
  const raw = value.trim().replace(/\\/g, "/");
  if (!raw) throw new ManualSourceError("File path is empty.");
  if (raw.startsWith("/") || /^[A-Za-z]:/.test(raw)) {
    throw new ManualSourceError(`File path "${value}" must be relative to manual-originals/.`);
  }
  const cleaned = raw.replace(/^\.\//, "");
  const segments = cleaned.split("/");
  if (!cleaned || segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new ManualSourceError(
      `File path "${value}" must not contain empty, "." or ".." segments.`,
    );
  }
  return cleaned;
}

export function parseCsv(text: string): CsvTable {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const records: CsvRecord[] = [];
  let values: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let recordLine = 1;

  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];
    if (inQuotes) {
      if (char === '"') {
        if (clean[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n") line += 1;
        field += char;
      }
      continue;
    }

    if (char === '"') {
      if (field.length > 0) {
        throw new ManualSourceError(
          `Unexpected quote in manual-sources.csv on line ${line}; quote the whole field.`,
        );
      }
      inQuotes = true;
    } else if (char === ",") {
      values.push(field);
      field = "";
    } else if (char === "\n") {
      values.push(field);
      records.push({ line: recordLine, values });
      values = [];
      field = "";
      line += 1;
      recordLine = line;
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    throw new ManualSourceError(`Unclosed quoted field in manual-sources.csv from line ${recordLine}.`);
  }
  if (field.length > 0 || values.length > 0) {
    values.push(field);
    records.push({ line: recordLine, values });
  }

  const nonEmpty = records.filter((record) => record.values.some((value) => value.trim() !== ""));
  if (nonEmpty.length === 0) {
    throw new ManualSourceError("manual-sources.csv is empty.");
  }
  const [head, ...rows] = nonEmpty;
  return { header: head.values.map((value) => value.trim().toLowerCase()), rows };
}

export function parseManualSources(
  text: string,
  knownSlots: ReadonlySet<string>,
): { rows: ManualSourceRow[]; warnings: string[] } {
  const table = parseCsv(text);
  const issues: string[] = [];
  const missingColumns = MANUAL_COLUMNS.filter((column) => !table.header.includes(column));
  if (missingColumns.length > 0) {
    throw new ManualSourceError(
      "manual-sources.csv is missing required columns.",
      missingColumns.map((column) => `missing column "${column}"`),
    );
  }

  const index = new Map<string, number>();
  for (const column of MANUAL_COLUMNS) {
    index.set(column, table.header.indexOf(column));
  }

  const rows: ManualSourceRow[] = [];
  const warnings: string[] = [];
  const seenFiles = new Set<string>();

  for (const record of table.rows) {
    const at = (column: ManualColumn): string =>
      (record.values[index.get(column) ?? -1] ?? "").trim();

    if (record.values.length > table.header.length) {
      issues.push(
        `row ${record.line}: has ${record.values.length} fields but the header has ${table.header.length}`,
      );
      continue;
    }

    const slot = at("slot");
    const fileValue = at("file");
    const sourcePageUrl = at("source_page_url");
    const photographer = at("photographer");
    const licenseName = at("license_name");
    const licenseUrl = at("license_url");

    if (!slot) issues.push(`row ${record.line}: slot is empty`);
    else if (!knownSlots.has(slot)) {
      issues.push(`row ${record.line}: unknown slot "${slot}"`);
    }
    if (!fileValue) issues.push(`row ${record.line}: file is empty`);
    if (!sourcePageUrl || !isHttpUrl(sourcePageUrl)) {
      issues.push(`row ${record.line}: source_page_url must be an absolute http(s) URL`);
    }
    if (!photographer) issues.push(`row ${record.line}: photographer is empty`);
    if (!licenseName) issues.push(`row ${record.line}: license_name is empty`);
    if (!licenseUrl || !isHttpUrl(licenseUrl)) {
      issues.push(`row ${record.line}: license_url must be an absolute http(s) URL`);
    }

    let file = "";
    if (fileValue) {
      try {
        file = normalizeManualPath(fileValue);
      } catch (error) {
        issues.push(
          `row ${record.line}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    if (licenseName && licenseLooksRestrictedForCommercialUse(licenseName)) {
      warnings.push(
        `row ${record.line}: licence "${licenseName}" may not allow commercial use; ` +
          "record written permission before deploying.",
      );
    }

    if (slot && file) {
      const key = `${slot}|${file.toLowerCase()}`;
      if (seenFiles.has(key)) {
        issues.push(`row ${record.line}: the file "${file}" is listed more than once for "${slot}"`);
      }
      seenFiles.add(key);
    }

    rows.push({
      row: record.line,
      slot,
      file,
      sourcePageUrl,
      photographer,
      licenseName,
      licenseUrl,
    });
  }

  if (issues.length > 0) {
    throw new ManualSourceError("manual-sources.csv is invalid.", issues);
  }
  return { rows, warnings };
}

export function matchManualFiles(
  rows: ManualSourceRow[],
  files: ManualFileRef[],
): { matches: ManualMatch[]; issues: string[] } {
  const issues: string[] = [];
  const matches: ManualMatch[] = [];
  const matched = new Set<string>();

  for (const row of rows) {
    const wanted = row.file.toLowerCase();
    const hasDirectory = wanted.includes("/");
    if (hasDirectory && wanted.split("/")[0] !== row.slot) {
      issues.push(
        `row ${row.row}: "${row.file}" is inside a folder that does not match slot "${row.slot}"`,
      );
      continue;
    }

    const candidates = files.filter((file) => {
      const relative = file.relative.toLowerCase();
      if (hasDirectory) return relative === wanted;
      const parts = relative.split("/");
      const name = parts[parts.length - 1];
      const directory = parts.length > 1 ? parts[0] : null;
      return name === wanted && (directory === null || directory === row.slot);
    });

    if (candidates.length === 0) {
      issues.push(
        `row ${row.row}: no file matching "${row.file}" for slot "${row.slot}" under manual-originals/`,
      );
      continue;
    }
    if (candidates.length > 1) {
      issues.push(
        `row ${row.row}: "${row.file}" is ambiguous; matches ${candidates
          .map((file) => file.relative)
          .join(", ")}`,
      );
      continue;
    }

    const file = candidates[0];
    if (matched.has(file.relative.toLowerCase())) {
      issues.push(`row ${row.row}: "${file.relative}" is already matched by another row`);
      continue;
    }
    matched.add(file.relative.toLowerCase());
    matches.push({ row, file });
  }

  for (const file of files) {
    if (!matched.has(file.relative.toLowerCase())) {
      issues.push(`"${file.relative}" has no matching row in manual-sources.csv`);
    }
  }

  return { matches, issues };
}
