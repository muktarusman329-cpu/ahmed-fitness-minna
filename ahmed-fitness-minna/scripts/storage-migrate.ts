import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Db } from "mongodb";
import { getDb, getMongoClient } from "../src/lib/mongodb";
import {
  isSafeLocalAssetPath,
  privateStorageImagePath,
  type ImagePurpose,
} from "../src/config/storage";
import { GYM_ID } from "../src/server/identity";
import { storageAssets } from "../src/server/storage/repository";
import { uploadImage } from "../src/server/storage/service";
import type { StorageEntityType } from "../src/server/storage/types";

/**
 * Migrates local image references to Cloudinary. Safe by default:
 *   npx tsx scripts/storage-migrate.ts            (dry run)
 *   npx tsx scripts/storage-migrate.ts --apply    (uploads + rewrites refs)
 *
 * There is deliberately no deletion step. Local files, prior DB values and
 * superseded storage assets are always preserved.
 */

type Candidate = {
  location: string;
  value: string;
  purpose: ImagePurpose;
  entityType: StorageEntityType;
  entityId: string | null;
  ownerUserId: string | null;
  setReference: (reference: string) => Promise<void>;
};

type Report = {
  dryRun: boolean;
  skipped: Array<{ location: string; reason: string }>;
  planned: Candidate[];
  uploaded: Array<{ location: string; assetId: string; reference: string; checksum: string }>;
  reused: Array<{ location: string; assetId: string; reference: string }>;
  failed: Array<{ location: string; reason: string }>;
};

const PUBLIC_ROOT = path.join(process.cwd(), "public");
const APPLY = process.argv.includes("--apply");

function isDemoPath(value: string): boolean {
  const lower = value.toLowerCase();
  return lower.includes("/demo") || lower.includes("demo-assets");
}

function resolveLocalFile(value: string): string | null {
  if (!isSafeLocalAssetPath(value)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  const resolved = path.resolve(PUBLIC_ROOT, decoded.replace(/^\/+/, ""));
  if (!resolved.startsWith(`${PUBLIC_ROOT}${path.sep}`)) return null;
  return resolved;
}

function settingsUpdater(
  db: Db,
  fieldPath: string,
): (reference: string) => Promise<void> {
  return async (reference) => {
    await db.collection<{ _id: string }>("gymSettings").updateOne(
      { _id: GYM_ID },
      {
        $set: {
          [`settings.${fieldPath}`]: reference,
          updatedAt: new Date(),
          updatedBy: "storage-migration",
        },
      },
    );
  };
}

function collectSettingsCandidates(db: Db, report: Report): Promise<void> {
  return (async () => {
    const record = await db
      .collection<{ _id: string; settings?: Record<string, unknown> }>("gymSettings")
      .findOne({ _id: GYM_ID });
    if (!record?.settings) return;
    const settings = record.settings as {
      brand?: { logo?: { src?: string }; favicon?: string };
      hero?: { poster?: { src?: string } };
      about?: { image?: { src?: string }; secondaryImage?: { src?: string } };
      contact?: { backgroundImage?: { src?: string } };
      gallery?: Array<{ image?: { src?: string } }>;
      seo?: { ogImage?: { src?: string } };
    };
    const add = (
      location: string,
      fieldPath: string,
      value: string | undefined,
      purpose: ImagePurpose,
    ) => {
      if (!value) return;
      if (!value.startsWith("/") || value.startsWith("//")) {
        report.skipped.push({ location, reason: "not a local path" });
        return;
      }
      if (isDemoPath(value)) {
        report.skipped.push({ location, reason: "demo asset" });
        return;
      }
      if (!resolveLocalFile(value)) {
        report.skipped.push({ location, reason: "unsafe or unreadable path" });
        return;
      }
      report.planned.push({
        location,
        value,
        purpose,
        entityType: "gymSettings",
        entityId: null,
        ownerUserId: null,
        setReference: settingsUpdater(db, fieldPath),
      });
    };

    add("settings.brand.logo.src", "brand.logo.src", settings.brand?.logo?.src, "branding-logo");
    add("settings.brand.favicon", "brand.favicon", settings.brand?.favicon, "branding-favicon");
    add("settings.hero.poster.src", "hero.poster.src", settings.hero?.poster?.src, "website-hero");
    add("settings.about.image.src", "about.image.src", settings.about?.image?.src, "website-about");
    add(
      "settings.about.secondaryImage.src",
      "about.secondaryImage.src",
      settings.about?.secondaryImage?.src,
      "website-about",
    );
    add(
      "settings.contact.backgroundImage.src",
      "contact.backgroundImage.src",
      settings.contact?.backgroundImage?.src,
      "website-hero",
    );
    settings.gallery?.forEach((item, index) => {
      add(`settings.gallery.${index}.image.src`, `gallery.${index}.image.src`, item.image?.src, "website-gallery");
    });
    add("settings.seo.ogImage.src", "seo.ogImage.src", settings.seo?.ogImage?.src, "website-hero");
  })();
}

async function collectProfileCandidates(db: Db, report: Report): Promise<void> {
  const members = await db
    .collection<{ userId: string; profilePhotoPath?: string }>("memberProfiles")
    .find({ gymId: GYM_ID })
    .project<{ userId: string; profilePhotoPath?: string }>({ userId: 1, profilePhotoPath: 1 })
    .toArray();
  for (const member of members) {
    const value = member.profilePhotoPath;
    if (!value || !value.startsWith("/") || value.startsWith("//")) continue;
    if (isDemoPath(value)) {
      report.skipped.push({ location: `memberProfiles:${member.userId}`, reason: "demo asset" });
      continue;
    }
    if (!resolveLocalFile(value)) {
      report.skipped.push({ location: `memberProfiles:${member.userId}`, reason: "unsafe path" });
      continue;
    }
    report.planned.push({
      location: `memberProfiles:${member.userId}`,
      value,
      purpose: "member-profile",
      entityType: "member",
      entityId: member.userId,
      ownerUserId: member.userId,
      setReference: async (reference) => {
        await db
          .collection("memberProfiles")
          .updateOne(
            { gymId: GYM_ID, userId: member.userId },
            { $set: { profilePhotoPath: reference, updatedAt: new Date() } },
          );
      },
    });
  }

  const trainers = await db
    .collection<{ userId: string; profilePhotoPath?: string }>("trainerProfiles")
    .find({ gymId: GYM_ID })
    .project<{ userId: string; profilePhotoPath?: string }>({ userId: 1, profilePhotoPath: 1 })
    .toArray();
  for (const trainer of trainers) {
    const value = trainer.profilePhotoPath;
    if (!value || !value.startsWith("/") || value.startsWith("//")) continue;
    if (isDemoPath(value)) {
      report.skipped.push({ location: `trainerProfiles:${trainer.userId}`, reason: "demo asset" });
      continue;
    }
    if (!resolveLocalFile(value)) {
      report.skipped.push({ location: `trainerProfiles:${trainer.userId}`, reason: "unsafe path" });
      continue;
    }
    report.planned.push({
      location: `trainerProfiles:${trainer.userId}`,
      value,
      purpose: "trainer-profile",
      entityType: "trainer",
      entityId: trainer.userId,
      ownerUserId: trainer.userId,
      setReference: async (reference) => {
        await db
          .collection("trainerProfiles")
          .updateOne(
            { gymId: GYM_ID, userId: trainer.userId },
            { $set: { profilePhotoPath: reference, updatedAt: new Date() } },
          );
      },
    });
  }
}

async function withRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }
  }
  throw lastError;
}

async function main(): Promise<void> {
  const report: Report = {
    dryRun: !APPLY,
    skipped: [],
    planned: [],
    uploaded: [],
    reused: [],
    failed: [],
  };
  const client = getMongoClient();
  try {
    const db = await getDb();
    await collectSettingsCandidates(db, report);
    await collectProfileCandidates(db, report);

    if (!APPLY) {
      console.info("Dry run: no files uploaded and no database records changed.");
      console.info(JSON.stringify(report, null, 2));
      return;
    }

    const checksumCache = new Map<string, { assetId: string; reference: string }>();

    for (const candidate of report.planned) {
      const filePath = resolveLocalFile(candidate.value);
      if (!filePath) {
        report.failed.push({ location: candidate.location, reason: "unresolved path" });
        continue;
      }
      try {
        const buffer = await readFile(filePath);
        const checksum = createHash("sha256").update(buffer).digest("hex");
        const cacheKey = `${checksum}:${candidate.purpose}`;

        const cached = checksumCache.get(cacheKey);
        if (cached) {
          await candidate.setReference(cached.reference);
          report.reused.push({ location: candidate.location, ...cached });
          continue;
        }

        const existing = await storageAssets(db).findOne({
          gymId: GYM_ID,
          checksum,
          purpose: candidate.purpose,
          status: "active",
        });
        if (existing) {
          const reference =
            existing.visibility === "private"
              ? privateStorageImagePath(existing.assetId)
              : existing.secureUrl;
          if (reference) {
            checksumCache.set(cacheKey, { assetId: existing.assetId, reference });
            await candidate.setReference(reference);
            report.reused.push({ location: candidate.location, assetId: existing.assetId, reference });
            continue;
          }
        }

        const asset = await withRetry(() =>
          uploadImage({
            actorUserId: "storage-migration",
            purpose: candidate.purpose,
            entityType: candidate.entityType,
            entityId: candidate.entityId,
            ownerUserId: candidate.ownerUserId,
            field: candidate.location,
            buffer,
            originalFilename: path.basename(filePath),
          }),
        );
        const reference =
          candidate.purpose === "member-profile"
            ? privateStorageImagePath(asset.assetId)
            : asset.src;
        if (!reference) {
          throw new Error("the provider did not return a usable reference");
        }
        checksumCache.set(cacheKey, { assetId: asset.assetId, reference });
        await candidate.setReference(reference);
        report.uploaded.push({
          location: candidate.location,
          assetId: asset.assetId,
          reference,
          checksum,
        });
      } catch (error) {
        report.failed.push({
          location: candidate.location,
          reason: error instanceof Error ? error.message : "unknown error",
        });
      }
    }

    console.info(JSON.stringify(report, null, 2));
    if (report.failed.length > 0) {
      console.error(`${report.failed.length} reference(s) failed; local files were not deleted.`);
      process.exitCode = 1;
    }
  } finally {
    await client.close().catch(() => undefined);
  }
}

void main().catch((error: unknown) => {
  console.error(
    "Storage migration failed:",
    error instanceof Error ? error.message : "UnknownError",
  );
  process.exitCode = 1;
});
