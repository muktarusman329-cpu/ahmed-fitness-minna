import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { PdfRaster, ReceiptLogos } from "@/server/receipt-pdf";

/**
 * Turns a CMS brand image into rasters the receipt writer can embed.
 *
 * The PDF writer in `receipt-pdf.ts` paints only text and filled rectangles, and it carries no
 * transparency model. Rather than bolt an `/SMask` plus `/ExtGState` onto a hand-rolled
 * cross-reference table, each mark is faded and flattened here onto the exact colour of the surface
 * it will land on: a JPEG that disappears into the ink header, and a JPEG that disappears into white
 * paper. The result needs no alpha channel in the document at all, which also means print drivers on
 * ordinary office printers cannot lose it.
 */

/** The header mark is drawn 32pt tall, so this is roughly 500dpi — sharp in print, small on disk. */
const HEADER_TARGET_HEIGHT = 220;
/** The paper watermark is drawn about 460pt wide, so this is roughly 220dpi. */
const WATERMARK_TARGET_WIDTH = 1400;

type Rgb = { r: number; g: number; b: number };

/** Must match `INK` in `receipt-pdf.ts`, or the header mark shows a visible rectangle. */
const HEADER_BACKGROUND: Rgb = { r: 28, g: 28, b: 28 };
/** Faint enough that black text on top keeps its full contrast ratio. */
const WATERMARK_OPACITY = 0.06;
const PAPER_BACKGROUND: Rgb = { r: 255, g: 255, b: 255 };
const FETCH_TIMEOUT_MS = 4_000;

/**
 * Brand assets are CMS-editable, so a stored value is not trusted to stay inside `public/`. Only an
 * absolute same-origin path that resolves under the public directory is read from disk.
 */
function localAssetPath(src: string): string | null {
  if (!src.startsWith("/") || src.startsWith("//")) return null;
  const withoutQuery = src.split(/[?#]/)[0];
  if (!withoutQuery || withoutQuery.includes("\0")) return null;
  const root = path.resolve(process.cwd(), "public");
  const resolved = path.resolve(root, `.${path.posix.normalize(withoutQuery)}`);
  return resolved.startsWith(root + path.sep) ? resolved : null;
}

async function readBrandImage(src: string): Promise<Buffer | null> {
  if (/^https?:\/\//i.test(src)) {
    const response = await fetch(src, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  }
  const local = localAssetPath(src);
  if (!local) return null;
  try {
    return await readFile(local);
  } catch {
    return null;
  }
}

/**
 * Fades the mark to `opacity` and flattens it onto `background` one pixel at a time. Doing the blend
 * here rather than through `composite` + `flatten` means the result does not depend on alpha
 * surviving any later stage, and the watermark strength is an explicit number instead of a
 * rendering hint. libvips keeps raw pixels unpremultiplied, so the standard over-formula applies.
 */
async function flattenOnto(
  input: Buffer,
  target: { width?: number; height?: number },
  background: Rgb,
  opacity: number,
): Promise<PdfRaster | null> {
  const resized = await sharp(input)
    .resize({ ...target, fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } = resized;
  if (!info.width || !info.height || info.channels !== 4) return null;

  const pixels = Buffer.alloc(info.width * info.height * 3);
  for (let read = 0, write = 0; read < data.length; read += 4, write += 3) {
    const coverage = (data[read + 3] / 255) * opacity;
    const remainder = 1 - coverage;
    pixels[write] = Math.round(background.r * remainder + data[read] * coverage);
    pixels[write + 1] = Math.round(background.g * remainder + data[read + 1] * coverage);
    pixels[write + 2] = Math.round(background.b * remainder + data[read + 2] * coverage);
  }

  const jpeg = await sharp(pixels, {
    raw: { width: info.width, height: info.height, channels: 3 },
  })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();

  return { jpeg, width: info.width, height: info.height };
}

export async function prepareReceiptLogos(sources: {
  header?: string | null;
  watermark?: string | null;
}): Promise<ReceiptLogos | null> {
  const headerSrc = sources.header?.trim();
  if (!headerSrc) return null;
  // `brand.logoOnLight` is nullable and unset on seeded/demo records, so the watermark falls back
  // to the header artwork rather than dropping the watermark entirely.
  const watermarkSrc = sources.watermark?.trim() || headerSrc;

  try {
    const [headerInput, watermarkInput] = await Promise.all([
      readBrandImage(headerSrc),
      watermarkSrc === headerSrc ? Promise.resolve(null) : readBrandImage(watermarkSrc),
    ]);
    if (!headerInput) return null;

    const header = await flattenOnto(
      headerInput,
      { height: HEADER_TARGET_HEIGHT },
      HEADER_BACKGROUND,
      1,
    );
    const watermark = await flattenOnto(
      watermarkInput ?? headerInput,
      { width: WATERMARK_TARGET_WIDTH },
      PAPER_BACKGROUND,
      WATERMARK_OPACITY,
    );
    return header && watermark ? { header, watermark } : null;
  } catch {
    // A receipt must always be issuable; branding is decoration, never a precondition.
    return null;
  }
}

/**
 * The QR pass is rasterised in the browser from its own SVG, and a data-URI SVG cannot pull in an
 * external image, so the mark has to arrive already inlined.
 */
export async function readBrandLogoDataUri(src: string | null | undefined): Promise<string | null> {
  const trimmed = src?.trim();
  if (!trimmed) return null;
  try {
    const input = await readBrandImage(trimmed);
    if (!input) return null;
    const png = await sharp(input).png({ compressionLevel: 9 }).toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}
