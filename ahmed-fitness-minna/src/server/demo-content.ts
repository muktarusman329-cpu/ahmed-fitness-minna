import "server-only";
import { cache } from "react";
import { rawConfig } from "../../gym.config";
import {
  gymConfigSchema,
  type GymConfig,
  type Program,
  type ScheduleSlot,
  type Trainer,
} from "@/config/schema";
import { getDb, getMongoDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";

export type DemoSiteContent = {
  programs: Program[];
  schedule: ScheduleSlot[];
  trainers: Trainer[];
};

type DemoSiteContentRecord = {
  _id: string;
  gymId: string;
  programs: unknown;
  schedule: unknown;
  trainers: unknown;
  seededAt: Date;
};

export function isDemoContentEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.DEMO_CONTENT_ENABLED === "false") return false;
  try {
    return getMongoDb().databaseName.endsWith("_demo");
  } catch {
    return false;
  }
}

export const getDemoSiteContent = cache(async (): Promise<DemoSiteContent | null> => {
  if (!isDemoContentEnabled()) return null;

  const db = await getDb();
  const record = await db
    .collection<DemoSiteContentRecord>("demoSiteContent")
    .findOne({ _id: "primary", gymId: GYM_ID });
  if (!record) return null;

  const parsed = gymConfigSchema.parse({
    ...rawConfig,
    programs: record.programs,
    schedule: record.schedule,
    trainers: record.trainers,
  });

  return {
    programs: parsed.programs,
    schedule: parsed.schedule,
    trainers: parsed.trainers,
  };
});

export function applyDemoSiteContent(
  config: GymConfig,
  demo: DemoSiteContent,
): GymConfig {
  return gymConfigSchema.parse({
    ...config,
    programs: demo.programs,
    schedule: demo.schedule,
    trainers: demo.trainers,
  });
}
