import { access, readFile } from "node:fs/promises";
import path from "node:path";

export type PhotoCredit = {
  id: string;
  slot: string;
  provider: "pexels" | "pixabay" | "openverse" | "manual";
  sourceName: string;
  sourcePageUrl: string;
  photographer: string;
  photographerUrl: string;
  licenseName: string;
  licenseUrl: string;
  query: string;
  alt: string;
};

export type PhotoCredits = {
  generatedAt: string;
  images: PhotoCredit[];
};

const manifestFile = path.join(process.cwd(), "demo-assets", "manifest.json");

function isCredit(value: unknown): value is PhotoCredit {
  if (!value || typeof value !== "object") return false;
  const credit = value as Record<string, unknown>;
  return (
    (credit.provider === "pexels" ||
      credit.provider === "pixabay" ||
      credit.provider === "openverse" ||
      credit.provider === "manual") &&
    (credit.sourceName === undefined || typeof credit.sourceName === "string") &&
    typeof credit.id === "string" &&
    typeof credit.slot === "string" &&
    typeof credit.sourcePageUrl === "string" &&
    typeof credit.photographer === "string" &&
    typeof credit.photographerUrl === "string" &&
    typeof credit.licenseName === "string" &&
    typeof credit.licenseUrl === "string" &&
    typeof credit.query === "string" &&
    typeof credit.alt === "string"
  );
}

export async function hasPhotoCredits(): Promise<boolean> {
  try {
    await access(manifestFile);
    return true;
  } catch {
    return false;
  }
}

export async function getPhotoCredits(): Promise<PhotoCredits | null> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(manifestFile, "utf8"));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const manifest = parsed as { generatedAt?: unknown; images?: unknown };
  if (!Array.isArray(manifest.images)) return null;
  const images = manifest.images.filter(isCredit).map((image) => ({
    ...image,
    sourceName: image.sourceName ?? "",
  }));
  if (images.length === 0) return null;
  return {
    generatedAt: typeof manifest.generatedAt === "string" ? manifest.generatedAt : "",
    images,
  };
}
