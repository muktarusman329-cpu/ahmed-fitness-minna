/**
 * Membership QR pass export helpers.
 *
 * The pass on screen is an inline `<svg>` produced by `qrcode.react`. Saving it as a PNG means
 * rebuilding that markup as a standalone document a browser can rasterise. The module geometry is
 * copied verbatim, so the saved code encodes exactly the token reception scans — only the quiet
 * zone and the canvas resolution change.
 */

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** QR specification quiet zone: four modules of white on every edge. */
export const QR_QUIET_ZONE_MODULES = 4;

/**
 * Requested longest edge of the saved image. The result is rounded to a whole number of modules so
 * every module lands on an integer pixel boundary and the edges stay sharp instead of blurring.
 */
export const QR_DOWNLOAD_PIXELS = 1024;

export type QrRasterDocument = {
  /** Standalone SVG ready to be rasterised to PNG. */
  svg: string;
  /** Final edge length in pixels, a whole multiple of the module count. */
  pixels: number;
  /** Modules across the image, quiet zone included. */
  modules: number;
  /** Present only when branding adds a footer band below the square code area. */
  heightPixels?: number;
};

export type QrPassBranding = {
  /** Wordmark drawn in the footer band. Escaped, because it comes from editable CMS copy. */
  wordmark?: string | null;
  /**
   * Brand mark as an inline `data:` URI. A data-URI SVG loaded into a canvas cannot fetch anything,
   * so an external URL would silently rasterise as nothing.
   */
  logoDataUri?: string | null;
  /** Brand accent for the frame. Values that are not a plain hex colour are ignored. */
  accent?: string | null;
};

/** White gutter between the quiet zone and the drawn frame, in modules. */
const QR_FRAME_PAD_MODULES = 3;
/** Footer band reserved for the wordmark, in modules. */
const QR_WORDMARK_BAND_MODULES = 11;

/**
 * A centre mark destroys the modules it covers, so it is sized against the recovery capacity of
 * level H (about 30% of codewords) and kept far below it. 22% of the edge is 4.8% of the area.
 */
const QR_LOGO_EDGE_FRACTION = 0.22;

const DATA_IMAGE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function viewBoxExtent(markup: string): number | null {
  const match = /\bviewBox="([^"]+)"/.exec(markup);
  if (!match) return null;
  const parts = match[1].trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || !parts.every((part) => Number.isFinite(part))) return null;
  const [minX, minY, width, height] = parts;
  // A QR document always starts at the origin and is square; anything else is not the pass.
  if (minX !== 0 || minY !== 0 || width !== height || width <= 0) return null;
  return width;
}

/**
 * Rebuilds a rendered QR `<svg>` as a standalone document with an opaque white background and a
 * quiet zone. Returns `null` when the markup is not a square QR document, so the caller can fail
 * loudly instead of downloading a broken image.
 *
 * Branding is additive and opt-in: without it the document geometry is byte-for-byte what it was,
 * and with it the code field stays pure black-on-white. Tinting the modules themselves is the one
 * thing that would cost scan reliability, so the brand lives in the frame, the wordmark band and a
 * small centre mark on an opaque plate — all of them outside or above the quiet zone's reach.
 */
export function buildQrRasterDocument(
  markup: string,
  options: { pixels?: number; quietZone?: number; branding?: QrPassBranding | null } = {},
): QrRasterDocument | null {
  const pixels = options.pixels ?? QR_DOWNLOAD_PIXELS;
  const quietZone = options.quietZone ?? QR_QUIET_ZONE_MODULES;
  const modules = viewBoxExtent(markup);
  if (modules === null) return null;

  const openEnd = markup.indexOf(">");
  const closeStart = markup.lastIndexOf("</svg>");
  if (openEnd < 0 || closeStart <= openEnd) return null;
  const body = markup.slice(openEnd + 1, closeStart);

  const branding = options.branding ?? null;
  const logo = branding?.logoDataUri && DATA_IMAGE.test(branding.logoDataUri) ? branding.logoDataUri : null;
  const rawWordmark = branding?.wordmark?.trim() ?? "";
  const wordmark = rawWordmark ? escapeXml(rawWordmark) : null;
  const accent = branding?.accent && HEX_COLOR.test(branding.accent) ? branding.accent : null;
  const framed = Boolean(logo || wordmark || accent);

  const pad = framed ? QR_FRAME_PAD_MODULES : 0;
  const band = wordmark ? QR_WORDMARK_BAND_MODULES : 0;
  const total = modules + quietZone * 2;
  const edge = total + pad * 2;
  const height = edge + band;
  const offset = pad + quietZone;

  const scale = Math.max(1, Math.round(pixels / edge));
  const size = edge * scale;

  let mark = "";
  if (accent) {
    const inset = pad / 2;
    mark +=
      `<rect x="${inset}" y="${inset}" width="${edge - inset * 2}" height="${edge - inset * 2}" ` +
      `rx="2" fill="none" stroke="${accent}" stroke-width="0.7"/>`;
  }

  let plate = "";
  if (logo) {
    let plateSide = Math.max(4, Math.round(modules * QR_LOGO_EDGE_FRACTION));
    // Keep the plate on whole modules so its edge never half-covers a module and greys it.
    if ((modules - plateSide) % 2 !== 0) plateSide += 1;
    const plateOffset = (modules - plateSide) / 2;
    const logoInset = 1;
    plate =
      `<rect x="${plateOffset}" y="${plateOffset}" width="${plateSide}" height="${plateSide}" ` +
      `rx="1.5" fill="#ffffff"/>` +
      `<image x="${plateOffset + logoInset}" y="${plateOffset + logoInset}" ` +
      `width="${plateSide - logoInset * 2}" height="${plateSide - logoInset * 2}" ` +
      `href="${logo}" xlink:href="${logo}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  let footer = "";
  if (wordmark) {
    // Bold Helvetica averages about 0.66em per uppercase glyph, so the size is fitted to the width
    // available instead of letting a long gym name spill past the frame.
    const fit = ((edge - pad * 2) * 0.92) / (0.66 * rawWordmark.length);
    const fontSize = Math.min(band * 0.4, fit);
    // Centred inside the reserved band, never riding up into the quiet zone above it.
    const baseline = edge + band / 2 + fontSize * 0.35;
    footer =
      `<text x="${(edge / 2).toFixed(2)}" y="${baseline.toFixed(2)}" text-anchor="middle" ` +
      `font-family="Helvetica, Arial, sans-serif" font-size="${fontSize.toFixed(2)}" ` +
      `font-weight="bold" letter-spacing="0.6" fill="#0a0a0a">${wordmark}</text>`;
  }

  return {
    svg:
      `<svg xmlns="${SVG_NAMESPACE}"${logo ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ""} width="${size}" height="${size + band * scale}" ` +
      `viewBox="0 0 ${edge} ${height}">` +
      `<rect width="${edge}" height="${height}" fill="#ffffff"/>` +
      mark +
      `<g transform="translate(${offset} ${offset})">${body}${plate}</g>` +
      footer +
      `</svg>`,
    pixels: size,
    modules: edge,
    ...(band ? { heightPixels: size + band * scale } : {}),
  };
}