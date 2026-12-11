import "server-only";
import type { PaymentReceipt } from "@/server/payment-receipts";

/**
 * A dependency-free PDF writer for the membership receipt.
 *
 * The receipt is one page of plain text on an A4 sheet, so it is emitted as PDF 1.4 with the
 * two base-14 Helvetica faces rather than pulling in a document library. The trade-off is that
 * the fonts are not embedded: viewers substitute metric-compatible Helvetica or Arial, and text
 * outside WinAnsiEncoding cannot be represented (see `toWinAnsi`). Everything else — the
 * cross-reference table, stream lengths and object offsets — is generated here and asserted by
 * `receipt-pdf.test.ts`.
 */

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 56;
const RIGHT_EDGE = PAGE_WIDTH - MARGIN;
const HEADER_HEIGHT = 108;
const FOOTER_RULE_Y = 64;

/** Helvetica advance widths, units per 1000, for printable ASCII (32-126). */
const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722,
  667, 611, 722, 667, 944, 667, 667, 611,
  278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333,
  500, 278, 556, 500, 722, 500, 500, 500,
  334, 260, 334, 584,
];

/** Helvetica-Bold advance widths, units per 1000, for printable ASCII (32-126). */
const HELVETICA_BOLD_WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975,
  722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722,
  667, 611, 722, 667, 944, 667, 667, 611,
  333, 278, 333, 584, 556, 333,
  556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389,
  556, 333, 611, 556, 778, 556, 556, 500,
  389, 280, 389, 584,
];

const FONT_RESOURCE = { regular: "/F1", bold: "/F2" } as const;
const FONT_WIDTHS = { regular: HELVETICA_WIDTHS, bold: HELVETICA_BOLD_WIDTHS } as const;

type FontKey = keyof typeof FONT_RESOURCE;
type Color = readonly [number, number, number];

const INK: Color = [0.11, 0.11, 0.11];
const MUTED: Color = [0.42, 0.42, 0.42];
const RULE: Color = [0.84, 0.84, 0.84];
const PAPER: Color = [1, 1, 1];
const ON_DARK: Color = [0.78, 0.78, 0.78];

const TRANSLITERATIONS: ReadonlyArray<readonly [string, string]> = [
  ["\u00A0", " "],
  ["₦", "NGN"],
  ["€", "EUR"],
  ["‘", "'"],
  ["’", "'"],
  ["“", '"'],
  ["”", '"'],
  ["–", "-"],
  ["—", "-"],
  ["…", "..."],
];

/**
 * Base-14 fonts speak WinAnsiEncoding, which covers printable ASCII and Latin-1. Characters
 * outside that range have no glyph, so they are folded down to their nearest ASCII form and
 * anything left over is dropped rather than written as an invalid byte.
 */
export function toWinAnsi(value: string): string {
  let text = value.replace(/\t/g, "  ");
  for (const [from, to] of TRANSLITERATIONS) text = text.split(from).join(to);
  let result = "";
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x20 && code <= 0xff) result += char;
  }
  return result;
}

function escapePdfString(value: string): string {
  return toWinAnsi(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function measureWidth(text: string, font: FontKey, size: number): number {
  const widths = FONT_WIDTHS[font];
  let units = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    units += code >= 32 && code <= 126 ? (widths[code - 32] ?? 556) : 556;
  }
  return (units / 1000) * size;
}

function coord(value: number): string {
  return String(Number(value.toFixed(2)));
}

function rgb(color: Color): string {
  return `${color[0]} ${color[1]} ${color[2]}`;
}

class ReceiptCanvas {
  private readonly operators: string[] = [];
  /** Painted before everything else, so text and rules always sit on top of the watermark. */
  private readonly backdrop: string[] = [];
  readonly images: { name: string; raster: PdfRaster }[] = [];

  fill(color: Color, x: number, y: number, width: number, height: number): void {
    this.operators.push(
      `${rgb(color)} rg`,
      `${coord(x)} ${coord(y)} ${coord(width)} ${coord(height)} re f`,
    );
  }

  /**
   * Places a registered raster as an axis-aligned rectangle in user space. `behind` routes it to the
   * backdrop layer, which is what keeps a white-backed watermark from erasing content it overlaps.
   */
  image(raster: PdfRaster, x: number, y: number, width: number, height: number, behind = false): void {
    const existing = this.images.find((entry) => entry.raster === raster);
    const name = existing?.name ?? `Im${this.images.length}`;
    if (!existing) this.images.push({ name, raster });
    const target = behind ? this.backdrop : this.operators;
    target.push(
      "q",
      `${coord(width)} 0 0 ${coord(height)} ${coord(x)} ${coord(y)} cm`,
      `/${name} Do`,
      "Q",
    );
  }

  rule(y: number, color: Color = RULE, lineWidth = 0.8): void {
    this.operators.push(
      `${rgb(color)} RG ${lineWidth} w`,
      `${coord(MARGIN)} ${coord(y)} m ${coord(RIGHT_EDGE)} ${coord(y)} l S`,
    );
  }

  text(
    value: string,
    x: number,
    y: number,
    options: {
      font?: FontKey;
      size?: number;
      color?: Color;
      align?: "left" | "center" | "right";
    } = {},
  ): void {
    const font = options.font ?? "regular";
    const size = options.size ?? 10;
    const rendered = toWinAnsi(value);
    const width = measureWidth(rendered, font, size);
    const offset = options.align === "right" ? x - width : options.align === "center" ? x - width / 2 : x;
    this.operators.push(
      "BT",
      `${rgb(options.color ?? INK)} rg`,
      `${FONT_RESOURCE[font]} ${coord(size)} Tf`,
      // `Tm` consumes six operands. A two-number form is malformed, and strict viewers then drop
      // the run — which is how a receipt can render as a blank page while still passing a
      // content-stream text assertion.
      `1 0 0 1 ${coord(offset)} ${coord(y)} Tm`,
      `(${escapePdfString(rendered)}) Tj`,
      "ET",
    );
  }

  /** Wraps `value` into lines that fit `width`, drawing each one `leading` points apart. */
  paragraph(
    value: string,
    x: number,
    startY: number,
    width: number,
    options: { font?: FontKey; size?: number; color?: Color; leading?: number } = {},
  ): number {
    const size = options.size ?? 9.5;
    const leading = options.leading ?? 13;
    const words = toWinAnsi(value).split(/\s+/).filter(Boolean);
    let line = "";
    let y = startY;
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measureWidth(candidate, options.font ?? "regular", size) > width && line) {
        this.text(line, x, y, options);
        y -= leading;
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) this.text(line, x, y, options);
    return y - leading;
  }

  toString(): string {
    return [...this.backdrop, ...this.operators].join("\n");
  }
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function lagosParts(isoDate: string): { year: string; month: number; day: string; hour: string; minute: string } | null {
  const time = new Date(isoDate);
  if (Number.isNaN(time.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(time);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: read("year"),
    month: Number.parseInt(read("month"), 10),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

function formatDate(isoDate: string | null): string {
  const parts = isoDate ? lagosParts(isoDate) : null;
  if (!parts) return "Not recorded";
  return `${parts.day} ${MONTHS[parts.month - 1] ?? ""} ${parts.year}`.trim();
}

function formatDateTime(isoDate: string | null): string {
  const parts = isoDate ? lagosParts(isoDate) : null;
  if (!parts) return "Not recorded";
  return `${formatDate(isoDate)}, ${parts.hour}:${parts.minute}`;
}

/** A ready-to-embed raster. `jpeg` is DCTDecode bytes, so the writer needs no predictor or alpha. */
export type PdfRaster = {
  jpeg: Buffer;
  width: number;
  height: number;
};

export type ReceiptLogos = {
  header: PdfRaster;
  watermark: PdfRaster;
};

export type ReceiptBranding = {
  gymName: string;
  tagline?: string;
  contactLine?: string;
  /** Absent or `null` renders the text-only header, which is the required fallback. */
  logos?: ReceiptLogos | null;
};

export function buildPaymentReceiptPdf(receipt: PaymentReceipt, branding: ReceiptBranding): Buffer<ArrayBuffer> {
  const canvas = new ReceiptCanvas();
  const logo = branding.logos?.header ?? null;
  const tagline = branding.tagline?.trim() || "Membership payment receipt";

  canvas.fill(INK, 0, PAGE_HEIGHT - HEADER_HEIGHT, PAGE_WIDTH, HEADER_HEIGHT);
  if (logo) {
    const markHeight = 32;
    const markWidth = markHeight * (logo.width / logo.height);
    canvas.image(logo, MARGIN, PAGE_HEIGHT - 24 - markHeight, markWidth, markHeight);
    canvas.text(branding.gymName, MARGIN, PAGE_HEIGHT - 78, { font: "bold", size: 13, color: PAPER });
    canvas.text(tagline, MARGIN, PAGE_HEIGHT - 94, { size: 9, color: ON_DARK });
    canvas.text(receipt.receiptNumber, RIGHT_EDGE, PAGE_HEIGHT - 44, {
      font: "bold",
      size: 11,
      color: PAPER,
      align: "right",
    });
    canvas.text(formatDateTime(receipt.transactionDate), RIGHT_EDGE, PAGE_HEIGHT - 62, {
      size: 9,
      color: ON_DARK,
      align: "right",
    });
  } else {
    canvas.text(branding.gymName, MARGIN, PAGE_HEIGHT - 50, { font: "bold", size: 20, color: PAPER });
    canvas.text(tagline, MARGIN, PAGE_HEIGHT - 74, { size: 9.5, color: ON_DARK });
    canvas.text(receipt.receiptNumber, RIGHT_EDGE, PAGE_HEIGHT - 50, {
      font: "bold",
      size: 11,
      color: PAPER,
      align: "right",
    });
    canvas.text(formatDateTime(receipt.transactionDate), RIGHT_EDGE, PAGE_HEIGHT - 74, {
      size: 9,
      color: ON_DARK,
      align: "right",
    });
  }

  let y = PAGE_HEIGHT - HEADER_HEIGHT - 46;

  const section = (label: string) => {
    canvas.text(label.toUpperCase(), MARGIN, y, { font: "bold", size: 8, color: MUTED });
    y -= 22;
  };
  const row = (label: string, value: string, emphasis = false) => {
    canvas.text(label, MARGIN, y, { size: 9.5, color: MUTED });
    canvas.text(value, RIGHT_EDGE, y, {
      font: emphasis ? "bold" : "regular",
      size: emphasis ? 12 : 10,
      align: "right",
    });
    y -= 22;
  };

  section("Billed to");
  canvas.text(receipt.customerName, MARGIN, y, { size: 12 });
  y -= 17;
  canvas.text(receipt.customerEmail, MARGIN, y, { size: 9.5, color: MUTED });
  y -= 15;
  if (receipt.memberNumber) {
    canvas.text(`Member number ${receipt.memberNumber}`, MARGIN, y, { size: 9.5, color: MUTED });
    y -= 15;
  }
  y -= 12;
  canvas.rule(y);
  y -= 30;

  section("Payment");
  row("Payment status", "Paid", true);
  row("Amount paid", `${receipt.currency} ${formatNumber(receipt.amountNaira)}`, true);
  row("Payment reference", receipt.paymentReference);
  row("Provider transaction", receipt.providerTransactionId ?? "Not recorded");
  row("Transaction date", formatDateTime(receipt.transactionDate));
  row("Settlement confirmed", formatDateTime(receipt.verifiedAt));
  y -= 12;
  canvas.rule(y);
  y -= 30;

  section("Membership");
  row("Plan", receipt.planName);
  row("Membership starts", formatDate(receipt.membershipStartsAt));
  row("Membership expires", formatDate(receipt.membershipExpiresAt));
  row("Subscription status", statusLabel(receipt.subscriptionStatus));
  y -= 12;
  canvas.rule(y);
  y -= 26;

  y = canvas.paragraph(
    "This receipt was issued after the payment provider confirmed settlement of the transaction above. " +
      "Membership access follows the recorded period. Keep it for your records.",
    MARGIN,
    y,
    PAGE_WIDTH - MARGIN * 2,
    { size: 9, color: MUTED, leading: 12.5 },
  );
  y -= 10;
  if (branding.contactLine?.trim()) {
    y = canvas.paragraph(branding.contactLine, MARGIN, y, PAGE_WIDTH - MARGIN * 2, {
      size: 8.5,
      color: MUTED,
      leading: 12,
    });
  }

  const watermark = branding.logos?.watermark ?? null;
  if (watermark) {
    // Centred in the body band and emitted on the backdrop layer, so the transaction rows, the
    // receipt number and the payment reference are all painted over it rather than beside it.
    const bandTop = PAGE_HEIGHT - HEADER_HEIGHT - 12;
    const bandBottom = FOOTER_RULE_Y + 14;
    const aspect = watermark.width / watermark.height;
    const height = Math.min((bandTop - bandBottom) * 0.4, (PAGE_WIDTH - MARGIN * 2 - 24) / aspect);
    const width = height * aspect;
    canvas.image(
      watermark,
      (PAGE_WIDTH - width) / 2,
      bandBottom + (bandTop - bandBottom - height) / 2,
      width,
      height,
      true,
    );
  }

  canvas.rule(FOOTER_RULE_Y);
  canvas.text(branding.gymName, MARGIN, 46, { size: 8.5, color: MUTED });
  canvas.text(`Receipt ${receipt.receiptNumber}`, RIGHT_EDGE, 46, { size: 8.5, color: MUTED, align: "right" });

  return assemblePdf(
    canvas,
    `Payment receipt ${receipt.receiptNumber}`,
    branding.gymName,
  );
}

function statusLabel(status: PaymentReceipt["subscriptionStatus"]): string {
  if (!status) return "Not recorded";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function assemblePdf(canvas: ReceiptCanvas, title: string, gymName: string): Buffer<ArrayBuffer> {
  const images = canvas.images;
  // Objects 1-7 are catalog, pages, page, contents, the two Helvetica faces and document info.
  // Every embedded raster takes the next free id, so the cross-reference table has to grow with it.
  const objectCount = 7 + images.length;
  const xobjectEntries = images
    .map((entry, index) => `/${entry.name} ${8 + index} 0 R`)
    .join(" ");
  const resources =
    "/Resources << /Font << /F1 5 0 R /F2 6 0 R >>" +
    (images.length ? ` /XObject << ${xobjectEntries} >>` : "") +
    ` /ProcSet [/PDF /Text${images.length ? " /ImageC" : ""}] >>`;

  const chunks: Buffer[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const write = (data: string | Buffer): number => {
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data, "latin1");
    chunks.push(buffer);
    const start = cursor;
    cursor += buffer.length;
    return start;
  };

  write("%PDF-1.4\n");
  write(Buffer.from([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  offsets[1] = write("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets[2] = write("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  offsets[3] = write(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${coord(PAGE_WIDTH)} ${coord(PAGE_HEIGHT)}] ` +
      `${resources} /Contents 4 0 R >>\nendobj\n`,
  );

  const stream = Buffer.from(canvas.toString(), "latin1");
  offsets[4] = write(`4 0 obj\n<< /Length ${stream.length} >>\nstream\n`);
  write(stream);
  write("\nendstream\nendobj\n");

  offsets[5] = write(
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
  );
  offsets[6] = write(
    "6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
  );
  offsets[7] = write(
    `7 0 obj\n<< /Title (${escapePdfString(title)}) /Author (${escapePdfString(gymName)}) ` +
      `/Creator (${escapePdfString(`${gymName} membership receipts`)}) >>\nendobj\n`,
  );

  images.forEach((entry, index) => {
    const id = 8 + index;
    offsets[id] = write(
      `${id} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${entry.raster.width} ` +
        `/Height ${entry.raster.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
        `/Filter /DCTDecode /Length ${entry.raster.jpeg.length} >>\nstream\n`,
    );
    write(entry.raster.jpeg);
    write("\nendstream\nendobj\n");
  });

  const startxref = cursor;
  let table = `xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= objectCount; id += 1) {
    table += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  write(table);
  write(
    `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${startxref}\n%%EOF\n`,
  );

  return Buffer.concat(chunks);
}