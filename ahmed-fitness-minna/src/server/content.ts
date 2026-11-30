import { cache } from "react";
import { rawConfig } from "../../gym.active.config";
import { gymConfigSchema, type GymConfig } from "@/config/schema";
import { createTheme, type Theme } from "@/config/theme";
import { getSiteUrl } from "@/lib/site";

export type SiteContent = GymConfig & {
  theme: Theme;
  siteUrl: string;
};

/**
 * The marketing site reads from gym.config.ts today. When Phase B lands, this
 * function can merge database overrides without changing any page component.
 */
export const getContent = cache(async (): Promise<SiteContent> => {
  const config = gymConfigSchema.parse(rawConfig);
  const theme = createTheme(config.colors);
  return { ...config, theme, siteUrl: getSiteUrl() };
});

export function getLeadInterests(config: GymConfig): string[] {
  return [...config.plans.map((plan) => plan.slug), "free-trial"];
}

export function findProgram(config: GymConfig, slug: string) {
  return config.programs.find((program) => program.slug === slug);
}

export function findTrainer(config: GymConfig, slug: string) {
  return config.trainers.find((trainer) => trainer.slug === slug);
}
