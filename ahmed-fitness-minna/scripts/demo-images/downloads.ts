import { access, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  ensureDir,
  originalsDir,
  relativePosix,
  repoRoot,
  thumbnailsDir,
  type Candidate,
} from "./shared";

const DOWNLOAD_TIMEOUT_MS = 60_000;

function extensionFrom(url: string, contentType: string): string {
  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.(jpe?g|png|webp|avif)$/i);
    if (match) return match[1].toLowerCase().replace("jpeg", "jpg");
  } catch {
    // Fall through to the content type.
  }
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("avif")) return "avif";
  return "jpg";
}

function safeToken(value: string): string {
  const token = value.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^[._]+/, "");
  return token || "image";
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function fetchImage(url: string, minBytes: number): Promise<{ buffer: Buffer; contentType: string }> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "gym-site-template-demo/1.0",
      // Some upstreams (including Openverse's thumbnail endpoint) return 406
      // for a restrictive image Accept list. The content type is checked below.
      Accept: "*/*",
    },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`download failed with HTTP ${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) {
    throw new Error("download did not return an image");
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < minBytes) {
    throw new Error("download is unexpectedly small");
  }
  return { buffer, contentType };
}

export async function downloadThumbnail(
  candidate: Candidate,
  refresh = false,
): Promise<{ file: string; downloadedAt: string }> {
  if (!candidate.thumbnailUrl) {
    throw new Error("candidate has no thumbnail URL");
  }
  const directory = path.join(thumbnailsDir, candidate.provider);
  await ensureDir(directory);
  const token = safeToken(candidate.providerId);

  if (!refresh) {
    for (const extension of ["jpg", "jpeg", "png", "webp", "avif"]) {
      const existing = path.join(directory, `${token}.${extension}`);
      if (await exists(existing)) {
        return { file: relativePosix(existing), downloadedAt: new Date().toISOString() };
      }
    }
  }

  const { buffer, contentType } = await fetchImage(candidate.thumbnailUrl, 2_000);
  const extension = extensionFrom(candidate.thumbnailUrl, contentType);
  const target = path.join(directory, `${token}.${extension}`);
  await writeFile(target, buffer);
  return { file: relativePosix(target), downloadedAt: new Date().toISOString() };
}

// Full-resolution files are fetched only for IDs a human approved in
// selection.json. Manual images already exist on disk.
export async function ensureApprovedOriginal(
  candidate: Candidate,
  refresh = false,
): Promise<{ file: string; downloadedAt: string }> {
  if (candidate.provider === "manual") {
    if (!candidate.originalFile) {
      throw new Error(`manual candidate ${candidate.id} has no original file`);
    }
    const full = path.join(repoRoot, candidate.originalFile);
    if (!(await exists(full))) {
      throw new Error(`manual original is missing: ${candidate.originalFile}`);
    }
    return { file: candidate.originalFile, downloadedAt: candidate.downloadedAt };
  }

  if (!candidate.originalUrl) {
    throw new Error(`candidate ${candidate.id} has no original URL`);
  }
  const directory = path.join(originalsDir, candidate.provider);
  await ensureDir(directory);
  const token = safeToken(candidate.providerId);

  if (!refresh) {
    for (const extension of ["jpg", "jpeg", "png", "webp", "avif"]) {
      const existing = path.join(directory, `${token}.${extension}`);
      if (await exists(existing)) {
        return { file: relativePosix(existing), downloadedAt: new Date().toISOString() };
      }
    }
  }

  const { buffer, contentType } = await fetchImage(candidate.originalUrl, 10_000);
  const extension = extensionFrom(candidate.originalUrl, contentType);
  const target = path.join(directory, `${token}.${extension}`);
  await writeFile(target, buffer);
  return { file: relativePosix(target), downloadedAt: new Date().toISOString() };
}
