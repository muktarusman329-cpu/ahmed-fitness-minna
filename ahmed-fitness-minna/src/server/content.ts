import { cache } from "react";
import { rawConfig } from "../../gym.config";
import { applyGymSettings } from "@/config/gym-settings";
import { gymConfigSchema, type GymConfig } from "@/config/schema";
import { createTheme, type Theme } from "@/config/theme";
import { getSiteUrl } from "@/lib/site";
import { getGymSettings } from "@/server/gym-settings";

export type SiteContent = GymConfig & {
  theme: Theme;
  siteUrl: string | null;
};

/** Combines confirmed defaults with persisted business settings for all routes. */
export const getContent = cache(async (): Promise<SiteContent> => {
  const baseConfig = gymConfigSchema.parse(rawConfig);
  const persisted = await getGymSettings();
  const config = applyGymSettings(baseConfig, persisted.settings);
  const theme = createTheme(config.colors);
  return { ...config, theme, siteUrl: getSiteUrl() };
});

export function getLeadInterests(config: GymConfig): string[] {
  return [...config.plans.map((plan) => plan.slug), "general-enquiry"];
}

export function findProgram(config: GymConfig, slug: string) {
  return config.programs.find((program) => program.slug === slug);
}

export function findTrainer(config: GymConfig, slug: string) {
  return config.trainers.find((trainer) => trainer.slug === slug);
}
