import { readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export const repoRoot = process.cwd();
export const demoRoot = path.join(repoRoot, "demo-assets");
export const originalsDir = path.join(demoRoot, "originals");
export const cacheDir = path.join(demoRoot, "cache");
export const thumbnailsDir = path.join(demoRoot, "thumbnails");
export const processedDir = path.join(demoRoot, "processed");
export const manualOriginalsDir = path.join(demoRoot, "manual-originals");
export const manualSourcesFile = path.join(demoRoot, "manual-sources.csv");
export const manualCandidatesFile = path.join(demoRoot, "manual-candidates.json");
export const publicDemoDir = path.join(repoRoot, "public", "content", "demo");
export const todoFile = path.join(demoRoot, "images.manifest.todo.json");
export const candidatesFile = path.join(demoRoot, "candidates.json");
export const rejectionFile = path.join(demoRoot, "rejections.json");
export const selectionFile = path.join(demoRoot, "selection.json");
export const selectionTemplateFile = path.join(demoRoot, "selection.template.json");
export const contactSheetFile = path.join(demoRoot, "contact-sheet.html");
export const outputManifestFile = path.join(demoRoot, "manifest.json");
export const creditsFile = path.join(demoRoot, "CREDITS.md");

// Pixabay is the primary API provider. Pexels is optional and only runs when a
// key is present. Openverse works anonymously and is always available. Manual
// images are supplied through demo:ingest.
export const apiProviderNames = ["pixabay", "openverse", "pexels"] as const;
export type ApiProvider = (typeof apiProviderNames)[number];
export const providerNames = [...apiProviderNames, "manual"] as const;
export type Provider = (typeof providerNames)[number];

export type ProviderInfo = {
  label: string;
  licenseName: string;
  licenseUrl: string;
  apiTermsUrl: string;
  homeUrl: string;
};

export const providerInfo: Record<Provider, ProviderInfo> = {
  pixabay: {
    label: "Pixabay",
    licenseName: "Pixabay Content License",
    licenseUrl: "https://pixabay.com/service/license-summary/",
    apiTermsUrl: "https://pixabay.com/api/docs/",
    homeUrl: "https://pixabay.com/",
  },
  openverse: {
    label: "Openverse",
    licenseName: "Creative Commons licence (recorded per image)",
    licenseUrl: "https://docs.openverse.org/terms_of_service.html",
    apiTermsUrl: "https://docs.openverse.org/terms_of_service.html",
    homeUrl: "https://openverse.org/",
  },
  pexels: {
    label: "Pexels",
    licenseName: "Pexels License",
    licenseUrl: "https://www.pexels.com/license/",
    apiTermsUrl: "https://www.pexels.com/api/documentation/",
    homeUrl: "https://www.pexels.com/",
  },
  manual: {
    label: "Manual source",
    licenseName: "Recorded per image",
    licenseUrl: "",
    apiTermsUrl: "",
    homeUrl: "",
  },
};

export function apiProvidersFor(keys: { pexels?: string; pixabay?: string }): ApiProvider[] {
  const providers: ApiProvider[] = [];
  if (keys.pixabay?.trim()) providers.push("pixabay");
  providers.push("openverse");
  if (keys.pexels?.trim()) providers.push("pexels");
  return providers;
}

const slotSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  group: z.string().min(1),
  configTarget: z.string().min(1),
  subject: z.enum(["people", "equipment"]),
  aspectRatio: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  minSourceLongEdge: z.number().int().positive(),
  providers: z.array(z.enum(providerNames)).min(1),
  responsiveWidths: z.array(z.union([z.number().int().positive(), z.literal("full")])).optional(),
  altHint: z.string().min(1),
  queries: z.object({
    pexels: z.array(z.string().min(1)).default([]),
    pixabay: z.array(z.string().min(1)).default([]),
    openverse: z.array(z.string().min(1)).default([]),
  }),
  notes: z.string().default(""),
});

export const todoSchema = z.object({
  schemaVersion: z.literal(1),
  purpose: z.string().min(1),
  generatedOn: z.string().min(1),
  status: z.string().min(1),
  providers: z.record(z.string(), z.unknown()),
  defaults: z.object({
    providers: z.array(z.enum(providerNames)).min(1),
    quality: z.number().int().min(1).max(100),
    responsiveWidths: z.array(z.union([z.number().int().positive(), z.literal("full")])).min(1),
    heroMaxBytes: z.number().int().positive(),
    imageMaxBytes: z.number().int().positive(),
    hardMaxBytes: z.number().int().positive(),
    minSourceLongEdge: z.number().int().positive(),
    candidatesPerSlot: z.number().int().positive(),
    alternatesPerSlot: z.number().int().nonnegative(),
    downloadDate: z.string(),
    colorTreatment: z.string(),
  }),
  targets: z.record(z.string(), z.unknown()),
  exclusions: z.record(z.string(), z.string()),
  slots: z.array(slotSchema).min(1),
});

export type ImageSlot = z.infer<typeof slotSchema>;
export type TodoManifest = z.infer<typeof todoSchema>;

export const candidateSchema = z.object({
  id: z.string().min(1),
  slot: z.string().min(1),
  provider: z.enum(providerNames),
  providerId: z.string().min(1),
  pageUrl: z.string().url(),
  photographer: z.string().default(""),
  photographerUrl: z.string().default(""),
  sourceName: z.string().min(1),
  licenseName: z.string().min(1),
  licenseUrl: z.string().url(),
  query: z.string().min(1),
  alt: z.string().min(1),
  tags: z.array(z.string()).default([]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  availableLongEdge: z.number().int().positive(),
  thumbnailFile: z.string().default(""),
  thumbnailUrl: z.string().default(""),
  originalFile: z.string().default(""),
  originalUrl: z.string().default(""),
  downloadedAt: z.string().default(""),
  score: z.number(),
  signals: z.array(z.string()).default([]),
  aiStatus: z.literal("unverified").default("unverified"),
});

export type Candidate = z.infer<typeof candidateSchema>;

export const rejectedSchema = z.object({
  slot: z.string(),
  provider: z.enum(providerNames),
  providerId: z.string(),
  query: z.string(),
  reasons: z.array(z.string()).min(1),
});

export type Rejected = z.infer<typeof rejectedSchema>;

const candidatesFileSchema = z.object({
  generatedAt: z.string(),
  slots: z.record(z.string(), z.array(candidateSchema)),
  rejected: z.array(rejectedSchema).default([]),
});

export type CandidatesFile = z.infer<typeof candidatesFileSchema>;

export function loadLocalEnv(): void {
  for (const file of [".env.local", ".env"]) {
    let content: string;
    try {
      content = readFileSync(path.join(repoRoot, file), "utf8");
    } catch {
      continue;
    }
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      let value = match[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      // A blank assignment must not mask a real value defined in the next file.
      if (value.length === 0) continue;
      process.env[match[1]] = value;
    }
  }
}

export async function readTodo(): Promise<TodoManifest> {
  const raw = JSON.parse(await readFile(todoFile, "utf8")) as unknown;
  return todoSchema.parse(raw);
}

export async function readCandidatesFile(): Promise<CandidatesFile> {
  const raw = JSON.parse(await readFile(candidatesFile, "utf8")) as unknown;
  return candidatesFileSchema.parse(raw);
}

export async function readSelection(): Promise<Record<string, string>> {
  const raw = JSON.parse(await readFile(selectionFile, "utf8")) as unknown;
  return z.record(z.string(), z.string()).parse(raw);
}

export async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

export function relativePosix(file: string): string {
  return path.relative(repoRoot, file).split(path.sep).join("/");
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// The largest width that can be produced by a cover crop without upscaling.
export function maxOutputWidth(
  source: { width: number; height: number },
  slot: ImageSlot,
): number {
  const heightBound = Math.floor((source.height * slot.width) / slot.height);
  const sourceBound = Math.min(source.width, heightBound);
  return Math.max(0, Math.min(slot.width, sourceBound));
}

export function outputWidths(
  slot: ImageSlot,
  defaults: (number | "full")[],
  source: { width: number; height: number },
): number[] {
  const max = maxOutputWidth(source, slot);
  if (max < 1) return [];
  const requested = (slot.responsiveWidths ?? defaults).filter(
    (value): value is number => typeof value === "number",
  );
  const widths = [...new Set(requested.filter((width) => width <= max))].sort(
    (a, b) => a - b,
  );
  widths.push(max);
  return [...new Set(widths)].sort((a, b) => a - b);
}

export function outputBaseName(slotId: string): string {
  return /-\d{2}$/.test(slotId) ? slotId : `${slotId}-01`;
}

export function parseArgs(argv: string[]): {
  refresh: boolean;
  providers: ApiProvider[];
  slots: string[] | null;
  dryRun: boolean;
} {
  const refresh = argv.includes("--refresh");
  const dryRun = argv.includes("--dry-run");
  const providerArg = argv.find((arg) => arg.startsWith("--provider="));
  const slotArg = argv.find((arg) => arg.startsWith("--slots="));
  const requestedProviders = providerArg?.slice("--provider=".length).split(",") ?? [];
  const invalid = requestedProviders.filter(
    (value) => !apiProviderNames.includes(value as ApiProvider),
  );
  if (invalid.length > 0) {
    throw new Error(
      `Unknown provider(s): ${invalid.join(", ")}. Use pixabay, openverse or pexels; ` +
        "manual images are always ingested from demo-assets/manual-originals.",
    );
  }
  return {
    refresh,
    dryRun,
    providers:
      requestedProviders.length > 0
        ? (requestedProviders as ApiProvider[])
        : [...apiProviderNames],
    slots: slotArg ? slotArg.slice("--slots=".length).split(",").filter(Boolean) : null,
  };
}
