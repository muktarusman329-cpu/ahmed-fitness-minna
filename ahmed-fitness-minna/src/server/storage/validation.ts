import "server-only";
import sharp, { type Metadata } from "sharp";

export class StorageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageValidationError";
  }
}

export type ValidatedImage = {
  buffer: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  format: "jpeg" | "png" | "webp";
  extension: "jpg" | "png" | "webp";
  width: number;
  height: number;
};

export type DocumentKind = "pdf" | "docx" | "xlsx" | "pptx";

export type ValidatedDocument = {
  buffer: Buffer;
  kind: DocumentKind;
  mimeType: string;
  extension: DocumentKind;
  format: DocumentKind;
};

const MAX_IMAGE_PIXELS = 40_000_000;
const MAX_IMAGE_DIMENSION = 12_000;

const IMAGE_FORMAT_INFO = {
  jpeg: { mimeType: "image/jpeg", extension: "jpg" },
  png: { mimeType: "image/png", extension: "png" },
  webp: { mimeType: "image/webp", extension: "webp" },
} as const;

export async function validateImageBuffer(
  buffer: Buffer,
  maxBytes: number,
): Promise<ValidatedImage> {
  if (buffer.length === 0) {
    throw new StorageValidationError("The image file is empty.");
  }
  if (buffer.length > maxBytes) {
    throw new StorageValidationError("The image exceeds the size limit.");
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
  } catch {
    throw new StorageValidationError("The file is not a readable JPEG, PNG or WebP image.");
  }

  const format = metadata.format;
  if (format !== "jpeg" && format !== "png" && format !== "webp") {
    throw new StorageValidationError("Only JPEG, PNG and WebP images are accepted.");
  }
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_IMAGE_DIMENSION ||
    height > MAX_IMAGE_DIMENSION ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new StorageValidationError("The image dimensions are not allowed.");
  }

  return {
    buffer,
    format,
    mimeType: IMAGE_FORMAT_INFO[format].mimeType,
    extension: IMAGE_FORMAT_INFO[format].extension,
    width,
    height,
  };
}

const DOCUMENT_MIME: Record<DocumentKind, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const OFFICE_REQUIRED_ENTRIES: Record<Exclude<DocumentKind, "pdf">, string[]> = {
  docx: ["[content_types].xml", "word/document.xml"],
  xlsx: ["[content_types].xml", "xl/workbook.xml"],
  pptx: ["[content_types].xml", "ppt/presentation.xml"],
};

export function documentKindFromFilename(filename: string): DocumentKind | null {
  const match = /\.([a-z0-9]+)$/i.exec(filename.trim());
  if (!match) return null;
  const extension = match[1].toLowerCase();
  if (extension === "pdf") return "pdf";
  if (extension === "docx") return "docx";
  if (extension === "xlsx") return "xlsx";
  if (extension === "pptx") return "pptx";
  return null;
}

export function validateDocumentBuffer(
  buffer: Buffer,
  filename: string,
  maxBytes: number,
): ValidatedDocument {
  if (buffer.length === 0) {
    throw new StorageValidationError("The document file is empty.");
  }
  if (buffer.length > maxBytes) {
    throw new StorageValidationError("The document exceeds the size limit.");
  }
  const kind = documentKindFromFilename(filename);
  if (!kind) {
    throw new StorageValidationError("Only PDF, DOCX, XLSX and PPTX documents are accepted.");
  }

  if (kind === "pdf") {
    assertPdf(buffer);
  } else {
    assertOfficeArchive(buffer, kind);
  }

  return {
    buffer,
    kind,
    mimeType: DOCUMENT_MIME[kind],
    extension: kind,
    format: kind,
  };
}

function assertPdf(buffer: Buffer): void {
  const headerWindow = buffer.subarray(0, 1024).toString("latin1");
  if (!headerWindow.includes("%PDF-")) {
    throw new StorageValidationError("The file is not a valid PDF document.");
  }
  const tailWindow = buffer
    .subarray(Math.max(0, buffer.length - 2048))
    .toString("latin1");
  if (!tailWindow.includes("%%EOF")) {
    throw new StorageValidationError("The PDF appears truncated or malformed.");
  }
}

const ZIP_LOCAL_HEADER = 0x04034b50;
const ZIP_CENTRAL_HEADER = 0x02014b50;
const ZIP_EOCD = 0x06054b50;
const ZIP64_EOCD_LOCATOR = 0x07064b50;

const MAX_ARCHIVE_ENTRIES = 5_000;
const MAX_ENTRY_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 200 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 200;
const MAX_ENTRY_NAME_LENGTH = 512;

function findEndOfCentralDirectory(buffer: Buffer): number {
  if (buffer.length < 22) {
    throw new StorageValidationError("The Office document is not a valid ZIP archive.");
  }
  const minimum = Math.max(0, buffer.length - 65_557);
  for (let offset = buffer.length - 22; offset >= minimum; offset -= 1) {
    if (buffer.readUInt32LE(offset) === ZIP_EOCD) {
      return offset;
    }
  }
  throw new StorageValidationError("The Office document is not a valid ZIP archive.");
}

function isUnsafeEntryName(name: string): boolean {
  const normalized = name.replace(/\\/g, "/");
  return (
    normalized.startsWith("/") ||
    normalized.includes("..") ||
    normalized.length === 0 ||
    normalized.length > MAX_ENTRY_NAME_LENGTH
  );
}

function assertOfficeArchive(
  buffer: Buffer,
  kind: Exclude<DocumentKind, "pdf">,
): void {
  if (buffer.length < 4 || buffer.readUInt32LE(0) !== ZIP_LOCAL_HEADER) {
    throw new StorageValidationError("The file is not a valid Office document.");
  }

  const eocdOffset = findEndOfCentralDirectory(buffer);
  if (eocdOffset + 22 > buffer.length) {
    throw new StorageValidationError("The Office document ZIP structure is malformed.");
  }
  const diskNumber = buffer.readUInt16LE(eocdOffset + 4);
  const centralDisk = buffer.readUInt16LE(eocdOffset + 6);
  const entriesOnDisk = buffer.readUInt16LE(eocdOffset + 8);
  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralOffset = buffer.readUInt32LE(eocdOffset + 16);
  const commentLength = buffer.readUInt16LE(eocdOffset + 20);

  if (
    diskNumber !== 0 ||
    centralDisk !== 0 ||
    entriesOnDisk !== totalEntries ||
    eocdOffset + 22 + commentLength !== buffer.length
  ) {
    throw new StorageValidationError("Multi-disk and malformed ZIP archives are not accepted.");
  }
  if (
    totalEntries === 0 ||
    totalEntries > MAX_ARCHIVE_ENTRIES ||
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff ||
    (eocdOffset >= 20 && buffer.readUInt32LE(eocdOffset - 20) === ZIP64_EOCD_LOCATOR)
  ) {
    throw new StorageValidationError("The Office document ZIP structure is not supported.");
  }
  if (centralOffset + centralSize > eocdOffset) {
    throw new StorageValidationError("The Office document ZIP structure is malformed.");
  }

  const entryNames = new Set<string>();
  let totalUncompressed = 0;
  let cursor = centralOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > eocdOffset || buffer.readUInt32LE(cursor) !== ZIP_CENTRAL_HEADER) {
      throw new StorageValidationError("The Office document ZIP directory is malformed.");
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const entryCommentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLength;

    if (nameLength === 0 || nameEnd > eocdOffset) {
      throw new StorageValidationError("The Office document ZIP directory is malformed.");
    }
    if ((flags & 0x0001) !== 0) {
      throw new StorageValidationError("Encrypted Office documents are not accepted.");
    }
    if (method !== 0 && method !== 8) {
      throw new StorageValidationError("The Office document uses an unsupported compression method.");
    }
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff
    ) {
      throw new StorageValidationError("ZIP64 Office documents are not supported.");
    }
    if (localOffset + 30 > centralOffset || buffer.readUInt32LE(localOffset) !== ZIP_LOCAL_HEADER) {
      throw new StorageValidationError("The Office document ZIP entry headers are malformed.");
    }

    const name = buffer.subarray(nameStart, nameEnd).toString("utf8");
    if (isUnsafeEntryName(name)) {
      throw new StorageValidationError("The Office document contains an unsafe ZIP entry path.");
    }
    if (uncompressedSize > MAX_ENTRY_UNCOMPRESSED_BYTES) {
      throw new StorageValidationError("An Office document entry exceeds the size limit.");
    }
    if (
      compressedSize > 0 &&
      uncompressedSize > 0 &&
      uncompressedSize / compressedSize > MAX_COMPRESSION_RATIO
    ) {
      throw new StorageValidationError("The Office document has a suspicious compression ratio.");
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new StorageValidationError("The Office document decompressed size exceeds the limit.");
    }

    entryNames.add(name.toLowerCase());
    cursor = nameEnd + extraLength + entryCommentLength;
  }

  if (cursor > centralOffset + centralSize) {
    throw new StorageValidationError("The Office document ZIP directory is malformed.");
  }

  for (const required of OFFICE_REQUIRED_ENTRIES[kind]) {
    if (!entryNames.has(required)) {
      throw new StorageValidationError(
        "The file does not contain the required Office document structure.",
      );
    }
  }
}
