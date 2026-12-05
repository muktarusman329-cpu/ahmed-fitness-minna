import { describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  StorageValidationError,
  validateDocumentBuffer,
  validateImageBuffer,
} from "@/server/storage/validation";

const MAX = 10 * 1024 * 1024;

async function makeImage(format: "png" | "jpeg" | "webp"): Promise<Buffer> {
  return sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .toFormat(format)
    .toBuffer();
}

type ZipEntry = {
  name: string;
  data?: Buffer;
  flags?: number;
  declaredUncompressed?: number;
  declaredCompressed?: number;
};

function buildZip(entries: ZipEntry[]): {
  buffer: Buffer;
  centralOffsets: number[];
} {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  const centralOffsets: number[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const data = entry.data ?? Buffer.from("x");
    const compressed = entry.declaredCompressed ?? data.length;
    const uncompressed = entry.declaredUncompressed ?? data.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(entry.flags ?? 0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(compressed, 18);
    local.writeUInt32LE(uncompressed, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(entry.flags ?? 0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(compressed, 20);
    central.writeUInt32LE(uncompressed, 24);
    central.writeUInt16LE(name.length, 28);
    centralOffsets.push(offset);
    centrals.push(central, name);

    offset += 30 + name.length + data.length;
  }

  const centralDirectory = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return {
    buffer: Buffer.concat([...locals, centralDirectory, eocd]),
    centralOffsets,
  };
}

function docx(extra: ZipEntry[] = []): Buffer {
  return buildZip([
    { name: "[Content_Types].xml" },
    { name: "word/document.xml" },
    ...extra,
  ]).buffer;
}

describe("image validation", () => {
  it("accepts JPEG, PNG and WebP images", async () => {
    for (const format of ["png", "jpeg", "webp"] as const) {
      const result = await validateImageBuffer(await makeImage(format), MAX);
      expect(result.format).toBe(format);
      expect(result.width).toBe(4);
      expect(result.height).toBe(4);
    }
  });

  it("rejects non-image content and oversized files", async () => {
    await expect(validateImageBuffer(Buffer.from("not an image"), MAX)).rejects.toBeInstanceOf(
      StorageValidationError,
    );
    await expect(validateImageBuffer(Buffer.alloc(MAX + 1), MAX)).rejects.toThrow(/size limit/i);
  });
});

describe("PDF validation", () => {
  it("accepts a complete PDF envelope and rejects malformed or truncated files", () => {
    const valid = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
    expect(validateDocumentBuffer(valid, "membership.pdf", MAX).kind).toBe("pdf");

    expect(() =>
      validateDocumentBuffer(Buffer.from("hello world"), "membership.pdf", MAX),
    ).toThrow(/valid PDF/i);
    expect(() =>
      validateDocumentBuffer(Buffer.from("%PDF-1.7\nno end marker"), "membership.pdf", MAX),
    ).toThrow(/truncated/i);
  });
});

describe("Office archive safety checks", () => {
  it("accepts a well-formed DOCX archive", () => {
    expect(validateDocumentBuffer(docx(), "agreement.docx", MAX).kind).toBe("docx");
  });

  it("rejects archives missing required Office entries", () => {
    const buffer = buildZip([{ name: "[Content_Types].xml" }]).buffer;
    expect(() => validateDocumentBuffer(buffer, "agreement.docx", MAX)).toThrow(
      /required Office document structure/i,
    );
  });

  it("rejects encrypted entries", () => {
    const buffer = buildZip([
      { name: "[Content_Types].xml", flags: 1 },
      { name: "word/document.xml" },
    ]).buffer;
    expect(() => validateDocumentBuffer(buffer, "agreement.docx", MAX)).toThrow(/Encrypted/i);
  });

  it("rejects malformed End of Central Directory records", () => {
    const buffer = docx();
    buffer.writeUInt32LE(0, buffer.length - 22);
    expect(() => validateDocumentBuffer(buffer, "agreement.docx", MAX)).toThrow(/ZIP archive/i);
  });

  it("rejects archives with too many entries", () => {
    const entries: ZipEntry[] = [];
    for (let index = 0; index < 5_001; index += 1) {
      entries.push({ name: `entry-${index}.txt` });
    }
    expect(() =>
      validateDocumentBuffer(buildZip(entries).buffer, "agreement.docx", MAX),
    ).toThrow(/not supported|limited|limit/i);
  });

  it("rejects an entry whose declared decompressed size is too large", () => {
    const buffer = buildZip([
      { name: "[Content_Types].xml" },
      { name: "word/document.xml", declaredUncompressed: 60 * 1024 * 1024 },
    ]).buffer;
    expect(() => validateDocumentBuffer(buffer, "agreement.docx", MAX)).toThrow(/size limit/i);
  });

  it("rejects suspicious compression ratios", () => {
    const buffer = buildZip([
      { name: "[Content_Types].xml" },
      { name: "word/document.xml", declaredCompressed: 10, declaredUncompressed: 5_000 },
    ]).buffer;
    expect(() => validateDocumentBuffer(buffer, "agreement.docx", MAX)).toThrow(/compression ratio/i);
  });

  it("rejects path traversal inside archive entry names", () => {
    const buffer = buildZip([
      { name: "[Content_Types].xml" },
      { name: "word/document.xml" },
      { name: "../escape.txt" },
    ]).buffer;
    expect(() => validateDocumentBuffer(buffer, "agreement.docx", MAX)).toThrow(/unsafe ZIP entry/i);
  });
});
