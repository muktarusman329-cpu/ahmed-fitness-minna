import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  ManualSourceError,
  matchManualFiles,
  parseManualSources,
  type ManualMatch,
} from "./manual-csv";
import {
  ensureDir,
  manualOriginalsDir,
  manualSourcesFile,
  providerInfo,
  relativePosix,
  thumbnailsDir,
  type Candidate,
  type ImageSlot,
  type TodoManifest,
} from "./shared";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".tif", ".tiff"]);

type ManualFile = { full: string; relative: string };

type ManualDimensions = {
  width: number;
  height: number;
  longEdge: number;
};

function isImageFile(name: string): boolean {
  return IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase());
}

async function listManualFiles(directory: string): Promise<ManualFile[]> {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const files: ManualFile[] = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listManualFiles(full)));
    } else if (entry.isFile() && isImageFile(entry.name)) {
      files.push({
        full,
        relative: path.relative(manualOriginalsDir, full).split(path.sep).join("/"),
      });
    }
  }
  return files.sort((a, b) => a.relative.localeCompare(b.relative));
}

function safeFullPath(relative: string): string {
  const root = path.resolve(manualOriginalsDir);
  const full = path.resolve(root, ...relative.split("/"));
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new ManualSourceError(`"${relative}" escapes manual-originals/.`);
  }
  return full;
}

function slug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "image";
}

async function dimensionsFor(full: string): Promise<ManualDimensions | null> {
  const metadata = await sharp(full).metadata();
  if (!metadata.width || !metadata.height) return null;
  const swapped = (metadata.orientation ?? 1) >= 5;
  const width = swapped ? metadata.height : metadata.width;
  const height = swapped ? metadata.width : metadata.height;
  return { width, height, longEdge: Math.max(width, height) };
}

async function writeThumbnail(full: string, candidateId: string): Promise<string> {
  const directory = path.join(thumbnailsDir, "manual");
  await ensureDir(directory);
  const target = path.join(directory, `${candidateId}.webp`);
  await sharp(full, { failOn: "error" })
    .rotate()
    .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72, effort: 4 })
    .toFile(target);
  return relativePosix(target);
}

export type ManualIngestResult = {
  candidates: Record<string, Candidate[]>;
  files: number;
  warnings: string[];
  slotsWithImages: string[];
};

export async function ingestManualCandidates(
  todo: TodoManifest,
  options: { generateThumbnails?: boolean } = {},
): Promise<ManualIngestResult> {
  const generateThumbnails = options.generateThumbnails ?? true;
  const knownSlots = new Map<string, ImageSlot>(todo.slots.map((slot) => [slot.id, slot]));
  const files = await listManualFiles(manualOriginalsDir);
  const result: ManualIngestResult = {
    candidates: {},
    files: files.length,
    warnings: [],
    slotsWithImages: [],
  };

  if (files.length === 0) return result;

  let csv: string;
  try {
    csv = await readFile(manualSourcesFile, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new ManualSourceError(
        "manual-originals/ contains images but demo-assets/manual-sources.csv is missing.",
        files.map((file) => `unmatched file "${file.relative}"`),
      );
    }
    throw error;
  }

  const parsed = parseManualSources(csv, new Set(knownSlots.keys()));
  result.warnings.push(...parsed.warnings);

  const matched = matchManualFiles(
    parsed.rows,
    files.map((file) => ({ relative: file.relative })),
  );
  if (matched.issues.length > 0) {
    throw new ManualSourceError("Manual image sources are incomplete.", matched.issues);
  }

  const byRelative = new Map(files.map((file) => [file.relative, file]));
  const issues: string[] = [];
  const prepared: { match: ManualMatch; slot: ImageSlot; full: string; dimensions: ManualDimensions }[] = [];
  const usedIds = new Set<string>();

  for (const match of matched.matches) {
    const slot = knownSlots.get(match.row.slot);
    const file = byRelative.get(match.file.relative);
    if (!slot || !file) continue;

    const id = `manual-${slug(match.file.relative)}`;
    if (usedIds.has(id)) {
      issues.push(`"${match.file.relative}": generated ID "${id}" collides with another file`);
      continue;
    }
    usedIds.add(id);

    let dimensions: ManualDimensions | null = null;
    try {
      dimensions = await dimensionsFor(file.full);
    } catch {
      issues.push(`"${match.file.relative}": could not be read as an image`);
      continue;
    }
    if (!dimensions) {
      issues.push(`"${match.file.relative}": image dimensions could not be read`);
      continue;
    }
    if (dimensions.longEdge < slot.minSourceLongEdge) {
      issues.push(
        `"${match.file.relative}" is ${dimensions.width}x${dimensions.height}; ` +
          `slot "${slot.id}" needs at least ${slot.minSourceLongEdge}px on the long edge`,
      );
      continue;
    }
    prepared.push({ match, slot, full: safeFullPath(match.file.relative), dimensions });
  }

  if (issues.length > 0) {
    throw new ManualSourceError("Manual images cannot be ingested.", issues);
  }

  for (const item of prepared) {
    const { match, slot, full, dimensions } = item;
    const providerId = slug(match.file.relative);
    const id = `manual-${providerId}`;
    const thumbnailFile = generateThumbnails ? await writeThumbnail(full, providerId) : "";
    const candidate: Candidate = {
      id,
      slot: slot.id,
      provider: "manual",
      providerId,
      pageUrl: match.row.sourcePageUrl,
      photographer: match.row.photographer,
      photographerUrl: "",
      sourceName: providerInfo.manual.label,
      licenseName: match.row.licenseName,
      licenseUrl: match.row.licenseUrl,
      query: "manual ingest",
      alt: slot.altHint,
      tags: [],
      width: dimensions.width,
      height: dimensions.height,
      availableLongEdge: dimensions.longEdge,
      thumbnailFile,
      thumbnailUrl: "",
      originalFile: relativePosix(full),
      originalUrl: "",
      downloadedAt: "",
      score: 100,
      signals: ["manual-source", "human-supplied"],
      aiStatus: "unverified",
    };
    (result.candidates[slot.id] ??= []).push(candidate);
  }

  result.slotsWithImages = Object.keys(result.candidates).sort();
  return result;
}
