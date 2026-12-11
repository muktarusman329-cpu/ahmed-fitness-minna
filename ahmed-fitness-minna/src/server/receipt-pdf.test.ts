import { describe, expect, it } from "vitest";
import { buildPaymentReceiptPdf, toWinAnsi, type PdfRaster } from "@/server/receipt-pdf";
import type { PaymentReceipt } from "@/server/payment-receipts";

const receipt: PaymentReceipt = {
  receiptNumber: "AF-RCP-1A2B3C4D5E6F",
  paymentReference: "AF-0123abc456def789",
  providerTransactionId: "9876543210",
  customerName: "Ahmed Muhammad",
  customerEmail: "ahmed@example.test",
  memberNumber: "AF-000123",
  planName: "Monthly Plan",
  amountNaira: 25_000,
  currency: "NGN",
  transactionDate: "2026-03-12T14:04:05.000Z",
  paidAt: "2026-03-12T14:04:05.000Z",
  verifiedAt: "2026-03-12T14:06:00.000Z",
  membershipStartsAt: "2026-03-12T00:00:00.000Z",
  membershipExpiresAt: "2026-04-12T00:00:00.000Z",
  subscriptionStatus: "active",
};

const branding = { gymName: "LAMAR FITNESS", tagline: "Train with intention" };

function objects(pdf: Buffer) {
  const text = pdf.toString("latin1");
  const startxref = Number.parseInt(text.slice(text.lastIndexOf("startxref") + 9), 10);
  const found = new Map<number, number>();
  for (const match of text.matchAll(/^(\d+) 0 obj$/gm)) {
    found.set(Number.parseInt(match[1], 10), match.index);
  }
  return { text, startxref, found };
}

describe("receipt pdf", () => {
  it("emits a PDF 1.4 document that ends with an EOF marker", () => {
    const pdf = buildPaymentReceiptPdf(receipt, branding);
    expect(pdf.subarray(0, 9).toString("latin1")).toBe("%PDF-1.4\n");
    expect(pdf.subarray(pdf.length - 6).toString("latin1")).toBe("%%EOF\n");
  });

  it("points every cross-reference entry at the object it claims", () => {
    const pdf = buildPaymentReceiptPdf(receipt, branding);
    const { text, startxref, found } = objects(pdf);

    expect(startxref).toBeGreaterThan(0);
    expect(text.slice(startxref, startxref + 9)).toBe("xref\n0 8\n");

    const table = text.slice(startxref + 9);
    for (let id = 0; id < 8; id += 1) {
      const record = table.slice(id * 20, id * 20 + 20);
      expect(record.length, `record ${id}`).toBe(20);
      expect(record.endsWith(id === 0 ? " f \n" : " n \n")).toBe(true);
      const offset = Number.parseInt(record.slice(0, 10), 10);
      if (id === 0) {
        expect(offset).toBe(0);
        continue;
      }
      expect(offset).toBe(found.get(id));
      expect(text.slice(offset, offset + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
    }
    expect(found.size).toBe(7);
    expect(text.slice(startxref + 9 + 8 * 20, startxref + 9 + 8 * 20 + 8)).toBe("trailer\n");
  });

  it("declares a stream length that matches the bytes actually written", () => {
    const pdf = buildPaymentReceiptPdf(receipt, branding);
    const text = pdf.toString("latin1");
    const declared = Number.parseInt(/<< \/Length (\d+) >>/.exec(text)?.[1] ?? "0", 10);
    expect(declared).toBeGreaterThan(0);

    const streamStart = text.indexOf("stream\n") + "stream\n".length;
    const streamEnd = text.indexOf("\nendstream");
    expect(streamEnd).toBeGreaterThan(streamStart);
    expect(streamEnd - streamStart).toBe(declared);
  });

  it("renders the verified payment facts on the page", () => {
    const pdf = buildPaymentReceiptPdf(receipt, branding).toString("latin1");
    for (const expected of [
      "LAMAR FITNESS",
      `(${receipt.receiptNumber})`,
      `(${receipt.customerName})`,
      `(${receipt.customerEmail})`,
      `(Member number ${receipt.memberNumber})`,
      `(${receipt.planName})`,
      `(${receipt.paymentReference})`,
      "(NGN 25,000.00)",
      "(Paid)",
      `(9876543210)`,
      "(Active)",
    ]) {
      expect(pdf, expected).toContain(expected);
    }
    // Document metadata follows the configured gym name rather than a hardcoded brand.
    expect(pdf).toContain("/Author (LAMAR FITNESS)");
    expect(pdf).toContain("/Creator (LAMAR FITNESS membership receipts)");
  });

  it("escapes parentheses and backslashes inside text", () => {
    const tricky = buildPaymentReceiptPdf(
      { ...receipt, customerName: "Ann (The) \\ Owner" },
      branding,
    ).toString("latin1");
    expect(tricky).toContain("(Ann \\(The\\) \\\\ Owner)");
  });

  it("is deterministic for the same transaction", () => {
    const first = buildPaymentReceiptPdf(receipt, branding);
    const second = buildPaymentReceiptPdf(receipt, branding);
    expect(first.equals(second)).toBe(true);
  });

  it("positions every text run with the six operands a Tm operator requires", () => {
    const text = buildPaymentReceiptPdf(receipt, branding).toString("latin1");
    const matrices = [...text.matchAll(/^(-?[\d.]+(?: -?[\d.]+)*) Tm$/gm)];

    expect(matrices.length).toBeGreaterThan(20);
    for (const match of matrices) {
      expect(match[1].split(" "), text.slice(match.index, match.index + 60)).toHaveLength(6);
    }
  });

  it("folds characters outside WinAnsiEncoding instead of writing invalid bytes", () => {
    expect(toWinAnsi("₦25,000")).toBe("NGN25,000");
    expect(toWinAnsi("café")).toBe("café");
    expect(toWinAnsi("a—b")).toBe("a-b");
    expect(toWinAnsi("ኣበበ")).toBe("");
    const pdf = buildPaymentReceiptPdf({ ...receipt, customerName: "Zoë" }, branding)
      .toString("latin1");
    expect(pdf).toContain("(Zoë)");
  });

  // The writer treats the JPEG as opaque bytes, so these stand in for the rasters `brand-logo.ts`
  // produces without dragging an image encoder into a structural test. Distinct shapes and lengths
  // keep each image dictionary findable on its own.
  function raster(seed: string, width: number, height: number, repeat: number): PdfRaster {
    return {
      jpeg: Buffer.concat([
        Buffer.from([0xff, 0xd8]),
        Buffer.from(seed.repeat(repeat), "latin1"),
        Buffer.from([0xff, 0xd9]),
      ]),
      width,
      height,
    };
  }

  describe("logo watermarks", () => {
    const header = raster("h", 480, 119, 64);
    const watermark = raster("w", 1400, 351, 96);
    const logos = { header, watermark };

    it("embeds each mark as a DCTDecode XObject and grows the cross-reference table", () => {
      const pdf = buildPaymentReceiptPdf(receipt, { ...branding, logos });
      const { text, startxref, found } = objects(pdf);

      expect(text).toContain("/XObject << /Im0 8 0 R /Im1 9 0 R >>");
      expect(text).toContain("/ProcSet [/PDF /Text /ImageC]");
      expect(text.slice(startxref, startxref + 10)).toBe("xref\n0 10\n");
      for (const id of [8, 9]) {
        const offset = found.get(id);
        expect(offset, `object ${id}`).toBeGreaterThan(0);
        expect(text.slice(offset!, offset! + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
      }
      expect(text).toContain("trailer\n<< /Size 10 ");
      expect(pdf.subarray(pdf.length - 6).toString("latin1")).toBe("%%EOF\n");
    });

    it("declares an image stream length that matches the bytes written", () => {
      const text = buildPaymentReceiptPdf(receipt, { ...branding, logos }).toString("latin1");
      for (const image of [header, watermark]) {
        const dictionary =
          `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ` +
          `/Length ${image.jpeg.length} >>\nstream\n`;
        const declared = text.indexOf(dictionary);
        expect(declared, "image dictionary").toBeGreaterThan(0);
        const body = declared + dictionary.length;
        expect(text.slice(body, body + image.jpeg.length)).toBe(image.jpeg.toString("latin1"));
        expect(text.slice(body + image.jpeg.length, body + image.jpeg.length + 11)).toBe(
          "\nendstream\n",
        );
      }
    });

    it("paints the watermark before every text run so it cannot hide a transaction detail", () => {
      const text = buildPaymentReceiptPdf(receipt, { ...branding, logos }).toString("latin1");
      expect(text.indexOf("/Im1 Do")).toBeLessThan(text.indexOf("0.11 0.11 0.11 rg"));
      expect(text.indexOf("/Im1 Do")).toBeLessThan(text.indexOf("BT"));

      // The header mark belongs on the ink band, so it follows the band fill and precedes the copy.
      expect(text.indexOf("/Im0 Do")).toBeGreaterThan(text.indexOf("re f"));
      expect(text.indexOf("/Im0 Do")).toBeLessThan(text.indexOf("(LAMAR FITNESS) Tj"));
    });

    it("leaves every recorded fact on the page alongside the marks", () => {
      const plain = buildPaymentReceiptPdf(receipt, branding).toString("latin1");
      const branded = buildPaymentReceiptPdf(receipt, { ...branding, logos }).toString("latin1");
      const strings = [...plain.matchAll(/\((?:[^()\\]|\\.)*\)/g)].map((match) => match[0]);
      expect(strings.length).toBeGreaterThan(20);
      for (const value of strings) expect(branded, value).toContain(value);
      expect(branded.match(/\/MediaBox \[[^\]]+\]/)?.[0]).toBe(
        plain.match(/\/MediaBox \[[^\]]+\]/)?.[0],
      );
    });

    it("renders the text-only header when no brand mark is configured", () => {
      const plain = buildPaymentReceiptPdf(receipt, branding).toString("latin1");
      const explicitNull = buildPaymentReceiptPdf(receipt, { ...branding, logos: null });
      expect(explicitNull.equals(buildPaymentReceiptPdf(receipt, branding))).toBe(true);
      expect(plain).not.toContain("/XObject");
      expect(plain).toContain("/ProcSet [/PDF /Text]");
    });
  });
});