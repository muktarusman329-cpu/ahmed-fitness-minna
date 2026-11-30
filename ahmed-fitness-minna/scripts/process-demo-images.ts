import { access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Sharp } from "sharp";
import { z } from "zod";
import { differenceHash, hamming } from "./demo-images/hash";
import { ensureApprovedOriginal } from "./demo-images/downloads";
import {
  creditsFile,
  ensureDir,
  outputBaseName,
  outputManifestFile,
  outputWidths,
  parseArgs,
  processedDir,
  publicDemoDir,
  readCandidatesFile,
  readSelection,
  readTodo,
  repoRoot,
  selectionFile,
  writeJson,
  type Candidate,
  type ImageSlot,
  type Provider,
  type TodoManifest,
} from "./demo-images/shared";

const QUALITY_LADDER = [78, 74, 70, 66, 62, 58, 54, 50];

type ProcessedFile = {
  file: string;
  width: number;
  height: number;
  bytes: number;
  quality: number;
};

type ManifestImage = {
  id: string;
  slot: string;
  source: string;
  provider: Provider;
  sourceName: string;
  sourcePageUrl: string;
  photographer: string;
  photographerUrl: string;
  licenseName: string;
  licenseUrl: string;
  query: string;
  downloadedAt: string;
  aiStatus: "unverified";
  original: { file: string; width: number; height: number };
  processed: { width: number; height: number; files: ProcessedFile[]; publicFile: string };
  alt: string;
  blurDataURL: string;
  dhash: string;
  overBudget: boolean;
  extraPublicFiles: string[];
};

const creditedImageSchema = z
  .object({
    slot: z.string(),
    sourceName: z.string(),
    sourcePageUrl: z.string(),
    photographer: z.string(),
    photographerUrl: z.string(),
    licenseName: z.string(),
    licenseUrl: z.string(),
  })
  .passthrough();

const existingManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    images: z.array(creditedImageSchema),
  })
  .passthrough();

type CreditImage = Pick<
  ManifestImage,
  | "slot"
  | "sourceName"
  | "sourcePageUrl"
  | "photographer"
  | "photographerUrl"
  | "licenseName"
  | "licenseUrl"
>;

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function sourceDimensions(
  file: string,
): Promise<{ width: number; height: number }> {
  const metadata = await sharp(file).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error(`Could not read dimensions for ${file}.`);
  }
  const swapped = metadata.orientation !== undefined && metadata.orientation >= 5;
  return swapped
    ? { width: metadata.height, height: metadata.width }
    : { width: metadata.width, height: metadata.height };
}

function budgetFor(slot: ImageSlot, todo: TodoManifest): { target: number; hard: number } {
  const hero = slot.group === "contact";
  return {
    target: hero ? todo.defaults.heroMaxBytes : todo.defaults.imageMaxBytes,
    hard: todo.defaults.hardMaxBytes,
  };
}

async function encodeToBudget(
  pipeline: Sharp,
  targetBytes: number,
): Promise<{ buffer: Buffer; quality: number }> {
  let last: { buffer: Buffer; quality: number } | null = null;
  for (const quality of QUALITY_LADDER) {
    const buffer = await pipeline
      .clone()
      .webp({ quality, smartSubsample: true, effort: 5 })
      .toBuffer();
    last = { buffer, quality };
    if (buffer.length <= targetBytes) return last;
  }
  return last as { buffer: Buffer; quality: number };
}

async function processSelection(
  todo: TodoManifest,
  slot: ImageSlot,
  candidate: Candidate,
): Promise<ManifestImage> {
  const original = path.join(repoRoot, candidate.originalFile);
  if (!(await exists(original))) {
    throw new Error(`Original is missing for ${slot.id}: ${candidate.originalFile}`);
  }
  const source = await sourceDimensions(original);
  const longEdge = Math.max(source.width, source.height);
  if (longEdge < slot.minSourceLongEdge) {
    throw new Error(
      `${slot.id}: source is ${source.width}x${source.height}; ` +
        `${slot.minSourceLongEdge}px long edge required. Choose another candidate.`,
    );
  }

  const widths = outputWidths(slot, todo.defaults.responsiveWidths, source);
  if (widths.length === 0) {
    throw new Error(
      `${slot.id}: source ${source.width}x${source.height} cannot fill a ${slot.width}x${slot.height} crop ` +
        "without upscaling. Choose another candidate.",
    );
  }
  const baseName = outputBaseName(slot.id);
  await ensureDir(processedDir);
  await ensureDir(publicDemoDir);

  const base = sharp(original, { failOn: "error" })
    .rotate()
    .toColourspace("srgb");
  const { target, hard } = budgetFor(slot, todo);
  const files: ProcessedFile[] = [];
  const extraPublicFiles: string[] = [];

  for (const width of widths) {
    const height = Math.round((width * slot.height) / slot.width);
    const pipeline = base.clone().resize(width, height, {
      fit: "cover",
      position: slot.subject === "people" ? "attention" : "entropy",
      kernel: "lanczos3",
    });
    const { buffer, quality } = await encodeToBudget(pipeline, target);
    const file = path.join(
      processedDir,
      width === slot.width ? `${baseName}.webp` : `${baseName}-${width}.webp`,
    );
    await writeFile(file, buffer);
    const info = await sharp(buffer).metadata();
    files.push({
      file: path.relative(repoRoot, file).split(path.sep).join("/"),
      width: info.width ?? width,
      height: info.height ?? height,
      bytes: buffer.length,
      quality,
    });
  }

  const full = files.find((file) => file.width === slot.width) ?? files[files.length - 1];
  const fullBuffer = await readFile(path.join(repoRoot, full.file));
  const publicFile = path.join(publicDemoDir, `${baseName}.webp`);
  await writeFile(publicFile, fullBuffer);
  const publicPath = `/content/demo/${baseName}.webp`;

  let finalPublicPath = publicPath;
  if (slot.id === "og-base") {
    const ogFile = path.join(publicDemoDir, "og-base.png");
    await sharp(fullBuffer).png({ compressionLevel: 9 }).toFile(ogFile);
    const ogProcessed = path.join(processedDir, "og-base.png");
    await writeFile(ogProcessed, await readFile(ogFile));
    extraPublicFiles.push("/content/demo/og-base.png");
    finalPublicPath = "/content/demo/og-base.png";
  }

  const blurBuffer = await base
    .clone()
    .resize({ width: 24, withoutEnlargement: true })
    .webp({ quality: 30 })
    .toBuffer();
  const overBudget = files.some((file) => file.bytes > hard);

  return {
    id: candidate.id,
    slot: slot.id,
    source: candidate.sourceName,
    provider: candidate.provider,
    sourceName: candidate.sourceName,
    sourcePageUrl: candidate.pageUrl,
    photographer: candidate.photographer,
    photographerUrl: candidate.photographerUrl,
    licenseName: candidate.licenseName,
    licenseUrl: candidate.licenseUrl,
    query: candidate.query,
    downloadedAt: candidate.downloadedAt,
    aiStatus: "unverified",
    original: { file: candidate.originalFile, ...source },
    processed: {
      width: full.width,
      height: full.height,
      files,
      publicFile: finalPublicPath,
    },
    alt: slot.altHint,
    blurDataURL: `data:image/webp;base64,${blurBuffer.toString("base64")}`,
    dhash: await differenceHash(original),
    overBudget,
    extraPublicFiles,
  };
}

function creditsMarkdown(images: CreditImage[]): string {
  const sourceNames = [...new Set(images.map((image) => image.sourceName))].sort();
  const lines = [
    "# Demo photography credits",
    "",
    "These images are used only by the demo deployment. They are excluded from",
    "`npm run package:template` together with `gym.demo.config.ts` and",
    "`demo-assets/`.",
    "",
    `Sources: ${sourceNames.join(", ")}. Each image records its creator, source`,
    "page and licence below; those links are also rendered on the /credits page.",
    "",
    "The selected images are temporary preview assets. AI status is",
    '"unverified" for every image: neither the provider metadata nor the file can',
    "prove an image is not AI-generated.",
    "",
  ];
  for (const image of images) {
    const photographer = image.photographerUrl
      ? `[${image.photographer}](${image.photographerUrl})`
      : image.photographer || "creator not recorded";
    lines.push(
      `- **${image.slot}** — ${photographer}, [source page](${image.sourcePageUrl}), ` +
        `${image.sourceName}. ${image.licenseName}: ${image.licenseUrl}.`,
    );
  }
  lines.push(
    "",
    "Sample testimonial portraits are illustrative only and do not represent real",
    "members or endorsements.",
    "",
  );
  return lines.join("\n");
}

async function readExistingImages(
  replacedSlots: Set<string>,
): Promise<{ manifestImages: unknown[]; creditImages: CreditImage[] }> {
  if (!(await exists(outputManifestFile))) {
    return { manifestImages: [], creditImages: [] };
  }

  const raw = JSON.parse(await readFile(outputManifestFile, "utf8")) as unknown;
  const manifest = existingManifestSchema.parse(raw);
  const images = manifest.images.filter((image) => !replacedSlots.has(image.slot));

  return {
    manifestImages: images,
    creditImages: images.map(
      ({
        slot,
        sourceName,
        sourcePageUrl,
        photographer,
        photographerUrl,
        licenseName,
        licenseUrl,
      }) => ({
        slot,
        sourceName,
        sourcePageUrl,
        photographer,
        photographerUrl,
        licenseName,
        licenseUrl,
      }),
    ),
  };
}

async function main(): Promise<void> {
  const todo = await readTodo();
  const candidatesFile = await readCandidatesFile();
  const requestedSlots = parseArgs(process.argv.slice(2)).slots;
  const knownSlotIds = new Set(todo.slots.map((slot) => slot.id));
  if (requestedSlots) {
    if (requestedSlots.length === 0) {
      throw new Error("Provide at least one slot after --slots=.");
    }
    const unknownSlots = requestedSlots.filter((slotId) => !knownSlotIds.has(slotId));
    if (unknownSlots.length > 0) {
      throw new Error(`Unknown slot(s): ${unknownSlots.join(", ")}.`);
    }
    if (new Set(requestedSlots).size !== requestedSlots.length) {
      throw new Error("--slots= must not contain duplicate slot IDs.");
    }
  }
  const slots = todo.slots.filter(
    (slot) => !requestedSlots || requestedSlots.includes(slot.id),
  );

  let selection: Record<string, string>;
  try {
    selection = await readSelection();
  } catch (error) {
    if (
      !(error instanceof Error && "code" in error && error.code === "ENOENT")
    ) {
      throw error;
    }
    console.error(
      `\nNo readable ${selectionFile}.\n\n` +
        "Open demo-assets/contact-sheet.html, approve one image ID per slot, then copy\n" +
        "demo-assets/selection.template.json to demo-assets/selection.json and fill it in.\n" +
        "Run npm run demo:process again.\n",
    );
    process.exit(1);
  }

  const missing: string[] = [];
  const chosen: { slot: ImageSlot; candidate: Candidate }[] = [];
  for (const slot of slots) {
    const id = selection[slot.id]?.trim();
    if (!id) {
      missing.push(slot.id);
      continue;
    }
    const candidate = (candidatesFile.slots[slot.id] ?? []).find((item) => item.id === id);
    if (!candidate) {
      throw new Error(
        `${slot.id}: selection ID "${id}" is not a shortlisted candidate for that slot.`,
      );
    }
    chosen.push({ slot, candidate });
  }
  if (missing.length > 0) {
    throw new Error(
      `Approval is incomplete. Fill these slots in demo-assets/selection.json: ${missing.join(", ")}`,
    );
  }

  // Full-resolution files are fetched here, only for IDs a human approved.
  const resolved: { slot: ImageSlot; candidate: Candidate }[] = [];
  for (const item of chosen) {
    const original = await ensureApprovedOriginal(item.candidate);
    resolved.push({
      slot: item.slot,
      candidate: {
        ...item.candidate,
        originalFile: original.file,
        downloadedAt: original.downloadedAt,
      },
    });
  }

  const hashes = new Map<string, string>();
  for (const { slot, candidate } of resolved) {
    const hash = await differenceHash(path.join(repoRoot, candidate.originalFile));
    const duplicate = [...hashes.entries()].find(
      ([, other]) => hamming(hash, other) <= 4,
    );
    if (duplicate) {
      throw new Error(
        `Near-duplicate images: ${slot.id} (${candidate.id}) and ${duplicate[0]}. ` +
          "Choose a different candidate for one of them.",
      );
    }
    hashes.set(slot.id, hash);
  }

  const images: ManifestImage[] = [];
  let totalBytes = 0;
  let overBudgetCount = 0;
  for (const [index, { slot, candidate }] of resolved.entries()) {
    const image = await processSelection(todo, slot, candidate);
    images.push(image);
    const fullBytes = image.processed.files.find((file) => file.width === slot.width)?.bytes ?? 0;
    totalBytes += fullBytes;
    if (image.overBudget) overBudgetCount += 1;
    console.log(
      `[${index + 1}/${chosen.length}] ${slot.id}  ${image.id}  ` +
        `${image.processed.width}x${image.processed.height}  ` +
        `${(fullBytes / 1024).toFixed(0)} KB full`,
    );
  }

  const replacedSlots = new Set(chosen.map(({ slot }) => slot.id));
  const existing = await readExistingImages(replacedSlots);
  await writeJson(outputManifestFile, {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    demoOnly: true,
    notice:
      "Demo photography. Excluded from the sellable template package. See LICENSES.md.",
    images: [...existing.manifestImages, ...images],
  });
  await writeFile(
    creditsFile,
    creditsMarkdown([...existing.creditImages, ...images]),
    "utf8",
  );

  console.log(`\nmanifest ${outputManifestFile}`);
  console.log(`credits  ${creditsFile}`);
  console.log(`full-size payload: ${(totalBytes / 1024).toFixed(0)} KB across ${images.length} images`);
  if (overBudgetCount > 0) {
    console.warn(
      `\nWarning: ${overBudgetCount} image(s) exceed the hard size cap even at the lowest quality. ` +
        "Review those slots or widen their budgets deliberately.",
    );
    process.exitCode = 1;
  }
  console.log(
    "\nNext: review the processed images, then wire the selected IDs into gym.demo.config.ts.",
  );
}

main().catch((error: unknown) => {
  console.error(
    `\nProcessing failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
