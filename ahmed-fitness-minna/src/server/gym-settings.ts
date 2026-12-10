import "server-only";
import type { Collection, Db } from "mongodb";
import { rawConfig } from "../../gym.config";
import { settingsFromConfig, gymSettingsSchema, type GymSettings } from "@/config/gym-settings";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";

type GymSettingsRecord = {
  _id: string;
  gymId: string;
  settings: GymSettings;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  updatedBy: string;
};

export type GymSettingsSnapshot = {
  settings: GymSettings;
  revision: number;
  updatedAt: string | null;
};

function settingsCollection(db: Db): Collection<GymSettingsRecord> {
  return db.collection<GymSettingsRecord>("gymSettings");
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

const LEGACY_BRAND_MARKERS = new Set(["AHMED FITNESS", "AHMED"]);

function replaceLegacyBrandCopy<T>(value: T): T {
  if (typeof value === "string") {
    return value
      .replace(/AHMED FITNESS/g, "LAMAR FITNESS")
      .replace(/Ahmed Fitness/g, "Lamar Fitness")
      .replace(/\bAHMED\b/g, "LAMAR")
      .replace(/\bAhmed\b/g, "Lamar") as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceLegacyBrandCopy(item)) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, replaceLegacyBrandCopy(item)]),
    ) as T;
  }
  return value;
}

/**
 * Branding saved before the LAMAR identity existed stays in MongoDB untouched.
 * Upgrade that legacy block in memory so every surface reads the official brand
 * while the database keeps its record and the owner keeps editing settings.
 */
function upgradeLegacyBrand(settings: GymSettings): GymSettings {
  if (
    !LEGACY_BRAND_MARKERS.has(settings.brand.name) &&
    !LEGACY_BRAND_MARKERS.has(settings.brand.shortName)
  ) {
    return settings;
  }
  return gymSettingsSchema.parse({
    ...replaceLegacyBrandCopy(settings),
    brand: rawConfig.brand,
    colors: rawConfig.colors,
  });
}

export async function getGymSettings(db?: Db): Promise<GymSettingsSnapshot> {
  const database = db ?? (await getDb());
  const record = await settingsCollection(database).findOne({ _id: GYM_ID });
  if (!record) {
    return {
      settings: settingsFromConfig(rawConfig),
      revision: 0,
      updatedAt: null,
    };
  }

  const settings = upgradeLegacyBrand(
    gymSettingsSchema.parse({
      ...record.settings,
      footer: record.settings.footer ?? settingsFromConfig(rawConfig).footer,
    }),
  );
  if (!Number.isSafeInteger(record.revision) || record.revision < 1) {
    throw new Error("Stored gym settings have an invalid revision.");
  }
  if (!(record.updatedAt instanceof Date) || Number.isNaN(record.updatedAt.getTime())) {
    throw new Error("Stored gym settings have an invalid update timestamp.");
  }

  return {
    settings,
    revision: record.revision,
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function saveGymSettings(
  settings: GymSettings,
  expectedRevision: number,
  updatedBy: string,
  db?: Db,
): Promise<GymSettingsSnapshot | null> {
  const parsedSettings = gymSettingsSchema.parse(settings);
  const database = db ?? (await getDb());
  const collection = settingsCollection(database);
  const now = new Date();

  try {
    const record = await collection.findOneAndUpdate(
      { _id: GYM_ID, revision: expectedRevision },
      {
        $set: {
          gymId: GYM_ID,
          settings: parsedSettings,
          updatedAt: now,
          updatedBy,
        },
        $setOnInsert: { createdAt: now },
        $inc: { revision: 1 },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (!record) return null;

    return {
      settings: gymSettingsSchema.parse(record.settings),
      revision: record.revision,
      updatedAt: record.updatedAt.toISOString(),
    };
  } catch (error) {
    if (isDuplicateKey(error)) return null;
    throw error;
  }
}
