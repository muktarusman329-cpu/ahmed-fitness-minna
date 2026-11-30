import { describe, expect, it } from "vitest";
import { rawConfig } from "../../gym.active.config";
import { gymConfigSchema } from "./schema";

function cloneConfig(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(rawConfig)) as Record<string, unknown>;
}

function issueMessages(result: ReturnType<typeof gymConfigSchema.safeParse>, path: string): string[] {
  if (result.success) return [];
  return result.error.issues
    .filter((issue) => issue.path.join(".") === path)
    .map((issue) => issue.message);
}

describe("gymConfigSchema", () => {
  it("accepts the shipped demo config", () => {
    const result = gymConfigSchema.safeParse(cloneConfig());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.brand.name).toBe(rawConfig.brand.name);
      expect(result.data.plans.length).toBeGreaterThan(0);
      expect(result.data.testimonials.length).toBeGreaterThan(0);
    }
  });

  it("rejects duplicate plan, program and trainer slugs", () => {
    const config = cloneConfig();
    const plans = config.plans as Array<{ slug: string }>;
    const programs = config.programs as Array<{ slug: string }>;
    const trainers = config.trainers as Array<{ slug: string }>;
    plans[1].slug = plans[0].slug;
    programs[1].slug = programs[0].slug;
    trainers[1].slug = trainers[0].slug;

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "plans")).toContain(`Duplicate slug "${plans[0].slug}".`);
    expect(issueMessages(result, "programs")).toContain(`Duplicate slug "${programs[0].slug}".`);
    expect(issueMessages(result, "trainers")).toContain(`Duplicate slug "${trainers[0].slug}".`);
  });

  it("rejects schedule entries that point at missing programs or trainers", () => {
    const config = cloneConfig();
    const schedule = config.schedule as Array<{ programSlug: string; trainerSlug: string }>;
    schedule[0].programSlug = "not-a-program";
    schedule[1].trainerSlug = "not-a-trainer";

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "schedule.0.programSlug")).toContain(
      'Unknown program "not-a-program".',
    );
    expect(issueMessages(result, "schedule.1.trainerSlug")).toContain(
      'Unknown trainer "not-a-trainer".',
    );
  });

  it("rejects duplicate schedule ids and gallery ids", () => {
    const config = cloneConfig();
    const schedule = config.schedule as Array<{ id: string }>;
    const gallery = config.gallery as Array<{ id: string }>;
    schedule[1].id = schedule[0].id;
    gallery[1].id = gallery[0].id;

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "schedule.1.id")).toContain(
      `Duplicate schedule id "${schedule[0].id}".`,
    );
    expect(issueMessages(result, "gallery.1.id")).toContain(
      `Duplicate gallery id "${gallery[0].id}".`,
    );
  });

  it("requires a visible notice on demo sites", () => {
    const config = cloneConfig();
    config.isDemo = true;
    delete config.demoNotice;

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "demoNotice")[0]).toMatch(/demo notice/i);
  });

  it("allows production sites without a demo notice", () => {
    const config = cloneConfig();
    config.isDemo = false;
    delete config.demoNotice;

    expect(gymConfigSchema.safeParse(config).success).toBe(true);
  });

  it("rejects malformed colours, times, prices and plate counts", () => {
    const config = cloneConfig();
    (config.colors as { primary: string }).primary = "#fff";
    (config.schedule as Array<{ startTime: string }>)[0].startTime = "6:00";
    (config.plans as Array<{ priceNaira: number; plateCount: number }>)[0].priceNaira = -1;
    (config.plans as Array<{ plateCount: number }>)[0].plateCount = 7;

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "colors.primary")[0]).toMatch(/six-digit hex/i);
    expect(issueMessages(result, "schedule.0.startTime")[0]).toMatch(/24-hour/i);
    expect(issueMessages(result, "plans.0.priceNaira").length).toBeGreaterThan(0);
    expect(issueMessages(result, "plans.0.plateCount").length).toBeGreaterThan(0);
  });

  it("requires alt text on every configured image", () => {
    const config = cloneConfig();
    (config.programs as Array<{ image: { alt: string } }>)[0].image.alt = "";

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "programs.0.image.alt")[0]).toMatch(/alt text/i);
  });
});
