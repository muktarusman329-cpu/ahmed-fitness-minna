import { describe, expect, it } from "vitest";
import { rawConfig } from "../../gym.config";
import { gymConfigSchema } from "./schema";

function cloneConfig(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(rawConfig)) as Record<string, unknown>;
}

function issueMessages(
  result: ReturnType<typeof gymConfigSchema.safeParse>,
  path: string,
): string[] {
  if (result.success) return [];
  return result.error.issues
    .filter((issue) => issue.path.join(".") === path)
    .map((issue) => issue.message);
}

function addLinkedContent(config: Record<string, unknown>) {
  config.programs = [
    {
      slug: "test-program",
      title: "Test program",
      description: "Test description",
      level: "Beginner",
      durationMinutes: 45,
      image: { src: "/images/test-program.webp", alt: "Test image", width: 1200, height: 900 },
      womenOnly: false,
    },
  ];
  config.trainers = [
    {
      slug: "test-trainer",
      name: "Test trainer",
      role: "Test role",
      bio: "Test biography",
      photo: { src: "/images/test-trainer.webp", alt: "Test image", width: 800, height: 800 },
      specialties: ["Test specialty"],
    },
  ];
  config.plans = [
    {
      slug: "test-plan",
      name: "Test plan",
      priceNaira: 100,
      billingPeriod: "Test period",
      features: ["Test feature"],
      highlighted: false,
      plateCount: 2,
      plateTone: "primary",
    },
  ];
  config.schedule = [
    {
      id: "test-slot-1",
      programSlug: "test-program",
      day: "Monday",
      startTime: "10:00",
      durationMinutes: 45,
      trainerSlug: "test-trainer",
      womenOnly: false,
      notes: "",
    },
    {
      id: "test-slot-2",
      programSlug: "test-program",
      day: "Tuesday",
      startTime: "11:00",
      durationMinutes: 45,
      trainerSlug: "test-trainer",
      womenOnly: false,
      notes: "",
    },
  ];
  config.gallery = [
    {
      id: "test-image-1",
      image: { src: "/images/test-1.webp", alt: "Test image", width: 1200, height: 900 },
    },
    {
      id: "test-image-2",
      image: { src: "/images/test-2.webp", alt: "Test image", width: 1200, height: 900 },
    },
  ];
}

describe("gymConfigSchema", () => {
  it("accepts LAMAR brand details with unconfigured business content", () => {
    const result = gymConfigSchema.safeParse(cloneConfig());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.brand.name).toBe("LAMAR FITNESS");
      expect(result.data.programs).toEqual([]);
      expect(result.data.plans).toEqual([]);
      expect(result.data.trainers).toEqual([]);
      expect(result.data.contact.phone).toBe("");
      expect(result.data.seo.ogImage).toBeNull();
    }
  });

  it("rejects duplicate plan, program and trainer slugs", () => {
    const config = cloneConfig();
    addLinkedContent(config);
    const plans = config.plans as Array<{ slug: string }>;
    const programs = config.programs as Array<{ slug: string }>;
    const trainers = config.trainers as Array<{ slug: string }>;
    plans.push({ ...plans[0] });
    programs.push({ ...programs[0] });
    trainers.push({ ...trainers[0] });

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "plans")).toContain('Duplicate slug "test-plan".');
    expect(issueMessages(result, "programs")).toContain('Duplicate slug "test-program".');
    expect(issueMessages(result, "trainers")).toContain('Duplicate slug "test-trainer".');
  });

  it("rejects schedule entries that point at missing programs or trainers", () => {
    const config = cloneConfig();
    addLinkedContent(config);
    const schedule = config.schedule as Array<{ programSlug: string; trainerSlug: string }>;
    schedule[0].programSlug = "missing-program";
    schedule[1].trainerSlug = "missing-trainer";

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "schedule.0.programSlug")).toContain(
      'Unknown program "missing-program".',
    );
    expect(issueMessages(result, "schedule.1.trainerSlug")).toContain(
      'Unknown trainer "missing-trainer".',
    );
  });

  it("rejects duplicate schedule ids and gallery ids", () => {
    const config = cloneConfig();
    addLinkedContent(config);
    const schedule = config.schedule as Array<{ id: string }>;
    const gallery = config.gallery as Array<{ id: string }>;
    schedule[1].id = schedule[0].id;
    gallery[1].id = gallery[0].id;

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "schedule.1.id")).toContain(
      'Duplicate schedule id "test-slot-1".',
    );
    expect(issueMessages(result, "gallery.1.id")).toContain(
      'Duplicate gallery id "test-image-1".',
    );
  });

  it("requires a privacy notice and consent copy before enabling the enquiry form", () => {
    const config = cloneConfig();
    (config.leadForm as { enabled: boolean }).enabled = true;

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "leadForm.enabled")[0]).toMatch(/privacy notice/i);
  });

  it("rejects malformed colours, times, prices and plate counts", () => {
    const config = cloneConfig();
    addLinkedContent(config);
    (config.colors as { primary: string }).primary = "#fff";
    (config.schedule as Array<{ startTime: string }>)[0].startTime = "6:00";
    (config.plans as Array<{ priceNaira: number }>)[0].priceNaira = -1;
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
    addLinkedContent(config);
    (config.programs as Array<{ image: { alt: string } }>)[0].image.alt = "";

    const result = gymConfigSchema.safeParse(config);
    expect(result.success).toBe(false);
    expect(issueMessages(result, "programs.0.image.alt")[0]).toMatch(/alt text/i);
  });
});
