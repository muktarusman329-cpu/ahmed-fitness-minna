import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isOpenverseLicenseAllowed,
  licenseLooksRestrictedForCommercialUse,
  openverseLicenseName,
} from "../../scripts/demo-images/licenses";
import {
  ManualSourceError,
  matchManualFiles,
  parseManualSources,
} from "../../scripts/demo-images/manual-csv";
import {
  apiProvidersFor,
  outputWidths,
  todoSchema,
  type ImageSlot,
  type TodoManifest,
} from "../../scripts/demo-images/shared";

const slots = new Set(["programs-strength"]);

const validCsv = `slot,file,source_page_url,photographer,license_name,license_url
programs-strength,programs-strength/rack.jpg,https://example.com/photo,Jane Doe,CC BY 4.0,https://creativecommons.org/licenses/by/4.0/
`;

function parseTodo(raw: unknown): TodoManifest {
  return todoSchema.parse(raw);
}

async function loadTodo(): Promise<TodoManifest> {
  const raw = JSON.parse(
    await readFile(path.join(process.cwd(), "demo-assets", "images.manifest.todo.json"), "utf8"),
  ) as unknown;
  return parseTodo(raw);
}

function slotById(todo: TodoManifest, id: string): ImageSlot {
  const slot = todo.slots.find((item) => item.id === id);
  if (!slot) throw new Error(`missing slot ${id}`);
  return slot;
}

describe("Openverse licence allowlist", () => {
  it("accepts only CC0, Public Domain Mark and CC BY", () => {
    for (const licence of ["cc0", "pdm", "by", "CC0", "BY"]) {
      expect(isOpenverseLicenseAllowed(licence)).toBe(true);
    }
    for (const licence of ["by-nc", "by-nd", "by-sa", "by-nc-sa", "sampling+", "", null, undefined]) {
      expect(isOpenverseLicenseAllowed(licence)).toBe(false);
    }
  });

  it("names licences with their version", () => {
    expect(openverseLicenseName("cc0", "1.0")).toBe("CC0 1.0");
    expect(openverseLicenseName("pdm", "1.0")).toBe("Public Domain Mark 1.0");
    expect(openverseLicenseName("by", "4.0")).toBe("CC BY 4.0");
    expect(openverseLicenseName("by")).toBe("CC BY");
  });

  it("flags restricted manual licences", () => {
    expect(licenseLooksRestrictedForCommercialUse("CC BY-NC 4.0")).toBe(true);
    expect(licenseLooksRestrictedForCommercialUse("CC BY-ND 4.0")).toBe(true);
    expect(licenseLooksRestrictedForCommercialUse("CC BY-SA 4.0")).toBe(true);
    expect(licenseLooksRestrictedForCommercialUse("All rights reserved")).toBe(true);
    expect(licenseLooksRestrictedForCommercialUse("CC BY 4.0")).toBe(false);
    expect(licenseLooksRestrictedForCommercialUse("CC0 1.0")).toBe(false);
  });
});

describe("manual sources CSV", () => {
  it("parses a complete row and matches its file", () => {
    const { rows, warnings } = parseManualSources(validCsv, slots);
    expect(rows).toHaveLength(1);
    expect(warnings).toEqual([]);
    expect(rows[0]).toMatchObject({
      slot: "programs-strength",
      file: "programs-strength/rack.jpg",
      photographer: "Jane Doe",
      licenseName: "CC BY 4.0",
    });

    const { matches, issues } = matchManualFiles(rows, [
      { relative: "programs-strength/rack.jpg" },
    ]);
    expect(issues).toEqual([]);
    expect(matches).toHaveLength(1);
  });

  it("fails when an image has no matching row", () => {
    const { rows } = parseManualSources(validCsv, slots);
    const { issues } = matchManualFiles(rows, [
      { relative: "programs-strength/rack.jpg" },
      { relative: "programs-strength/extra.jpg" },
    ]);
    expect(issues).toContain(
      '"programs-strength/extra.jpg" has no matching row in manual-sources.csv',
    );
  });

  it("fails when a row points at a missing file", () => {
    const { rows } = parseManualSources(validCsv, slots);
    const { issues } = matchManualFiles(rows, []);
    expect(issues).toContain(
      'row 2: no file matching "programs-strength/rack.jpg" for slot "programs-strength" under manual-originals/',
    );
  });

  it("rejects unknown slots, blank licences and escaping paths", () => {
    const csv = `slot,file,source_page_url,photographer,license_name,license_url
unknown-slot,../escape.jpg,not-a-url,,,
`;
    expect(() => parseManualSources(csv, slots)).toThrow(ManualSourceError);
    try {
      parseManualSources(csv, slots);
    } catch (error) {
      const issues = (error as ManualSourceError).issues.join("\n");
      expect(issues).toContain('unknown slot "unknown-slot"');
      expect(issues).toContain("source_page_url must be an absolute http(s) URL");
      expect(issues).toContain("photographer is empty");
      expect(issues).toContain("license_name is empty");
      expect(issues).toContain("license_url must be an absolute http(s) URL");
      expect(issues).toContain("must not contain empty");
    }
  });

  it("requires every required column", () => {
    expect(() => parseManualSources("slot,file\nprograms-strength,x.jpg\n", slots)).toThrow(
      ManualSourceError,
    );
  });
});

describe("no-upscale output widths", () => {
  async function widthsFor(slotId: string, source: { width: number; height: number }) {
    const todo = await loadTodo();
    return outputWidths(slotById(todo, slotId), todo.defaults.responsiveWidths, source);
  }

  it("uses the display width when the source is large enough", async () => {
    expect(await widthsFor("programs-strength", { width: 2000, height: 1500 })).toEqual([
      400, 800, 1200,
    ]);
  });

  it("caps at the source width", async () => {
    expect(await widthsFor("programs-strength", { width: 800, height: 600 })).toEqual([
      400, 800,
    ]);
  });

  it("caps at the height-limited crop", async () => {
    // 16:9 source in a 4:3 slot: 720 * 1200 / 900 = 960.
    expect(await widthsFor("programs-strength", { width: 1280, height: 720 })).toEqual([
      400, 800, 960,
    ]);
  });

  it("never upscales a 1280 API image into a 1920 slot", async () => {
    expect(await widthsFor("contact-background", { width: 1280, height: 720 })).toEqual([
      400, 800, 1200, 1280,
    ]);
  });

  it("keeps a tiny source at its own width instead of upscaling", async () => {
    expect(await widthsFor("contact-background", { width: 100, height: 100 })).toEqual([100]);
  });
});

describe("demo image manifest", () => {
  it("declares every provider and an Openverse query for every slot", async () => {
    const todo = await loadTodo();
    expect(todo.slots).toHaveLength(29);
    expect(todo.defaults.providers).toEqual(["pixabay", "openverse", "pexels", "manual"]);
    for (const slot of todo.slots) {
      expect(slot.queries.openverse.length).toBeGreaterThan(0);
      expect(slot.providers).toContain("openverse");
      expect(slot.providers).toContain("manual");
    }
  });

  it("uses resolution limits that match the display sizes", async () => {
    const todo = await loadTodo();
    for (const slot of todo.slots) {
      if (slot.id === "gallery-detail") {
        expect(slot.minSourceLongEdge).toBe(1200);
      } else if (slot.group === "gallery" || slot.group === "about") {
        expect(slot.minSourceLongEdge).toBe(1280);
      }
      if (slot.group === "contact") {
        expect(slot.minSourceLongEdge).toBe(1920);
        expect(slot.providers).not.toContain("pixabay");
      }
      if (
        slot.id !== "gallery-detail" &&
        slot.group !== "gallery" &&
        slot.group !== "about" &&
        slot.group !== "contact"
      ) {
        expect(slot.minSourceLongEdge).toBe(1200);
      }
      expect(slot.minSourceLongEdge).toBeGreaterThanOrEqual(Math.min(slot.width, slot.height));
    }
  });
});

describe("provider availability", () => {
  it("always includes Openverse and only includes keyed providers", () => {
    expect(apiProvidersFor({})).toEqual(["openverse"]);
    expect(apiProvidersFor({ pixabay: "x" })).toEqual(["pixabay", "openverse"]);
    expect(apiProvidersFor({ pixabay: "x", pexels: "y" })).toEqual([
      "pixabay",
      "openverse",
      "pexels",
    ]);
    expect(apiProvidersFor({ pixabay: "  ", pexels: "" })).toEqual(["openverse"]);
  });
});
