import "server-only";
import type { StorageAssetRecord } from "@/server/storage/types";
import { createPrivateDownloadUrl } from "@/server/storage/service";

export class StorageRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "StorageRequestError";
    this.status = status;
  }
}

const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

export async function readMultipart(
  request: Request,
  maxBytes: number,
): Promise<{ file: File; fields: FormData }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new StorageRequestError("Send a multipart/form-data upload.", 400);
  }
  const hardLimit = maxBytes + MULTIPART_OVERHEAD_BYTES;
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > hardLimit) {
    throw new StorageRequestError("The uploaded file exceeds the size limit.", 413);
  }

  // Read with a hard byte ceiling so a chunked body without content-length
  // cannot force unbounded buffering before the per-file check below.
  let fields: FormData;
  try {
    if (!request.body) throw new Error("empty body");
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > hardLimit) {
        await reader.cancel().catch(() => undefined);
        throw new StorageRequestError("The uploaded file exceeds the size limit.", 413);
      }
      chunks.push(value);
    }
    fields = await new Response(Buffer.concat(chunks), {
      headers: { "content-type": contentType },
    }).formData();
  } catch (error) {
    if (error instanceof StorageRequestError) throw error;
    throw new StorageRequestError("Send a valid multipart upload.", 400);
  }

  const file = fields.get("file");
  if (!(file instanceof File)) {
    throw new StorageRequestError("A file field is required.", 400);
  }
  if (file.size < 1) {
    throw new StorageRequestError("The uploaded file is empty.", 400);
  }
  if (file.size > maxBytes) {
    throw new StorageRequestError("The uploaded file exceeds the size limit.", 413);
  }
  return { file, fields };
}

export function readField(fields: FormData, name: string): string {
  const value = fields.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Strips characters that could break or inject a Content-Disposition header. */
export function sanitizeFilename(filename: string): string {
  const cleaned = filename
    .replace(/[\r\n"]/g, "_")
    .replace(/[\\/]/g, "_")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 200) : "download";
}

export function contentDisposition(
  type: "inline" | "attachment",
  filename: string,
): string {
  const safe = sanitizeFilename(filename);
  const ascii = safe.replace(/[^\x20-\x7e]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

export async function streamAssetResponse(
  asset: StorageAssetRecord,
  disposition: "inline" | "attachment",
): Promise<Response> {
  const { url } = createPrivateDownloadUrl(asset, {
    attachment: disposition === "attachment" ? sanitizeFilename(asset.originalFilename) : undefined,
  });

  // Bound time-to-first-byte only; a single signal deadline would also abort
  // the body mid-stream and truncate large documents on slow connections.
  const controller = new AbortController();
  const headerTimeout = setTimeout(() => controller.abort(), 30_000);
  let upstream: Response;
  try {
    upstream = await fetch(url, { cache: "no-store", signal: controller.signal });
  } catch {
    return new Response("The stored file could not be retrieved.", { status: 502 });
  } finally {
    clearTimeout(headerTimeout);
  }
  if (!upstream.ok || !upstream.body) {
    return new Response("The stored file could not be retrieved.", { status: 502 });
  }

  const headers = new Headers({
    "Content-Type": asset.mimeType,
    "Content-Disposition": contentDisposition(disposition, asset.originalFilename),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);

  return new Response(upstream.body, { status: 200, headers });
}
