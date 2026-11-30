import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildTemplatePackage } from "../../scripts/package-template";

const envFile = /^\.env(\.|$)/;

describe("template package", () => {
  it("never ships demo images, demo config or demo brand strings", async () => {
    const result = await buildTemplatePackage({ archive: false });

    expect(result.violations).toEqual([]);
    expect(result.files).toContain("gym.config.ts");
    expect(result.files).not.toContain("gym.demo.config.ts");
    expect(result.files).not.toContain("gym.active.config.ts");
    expect(result.files.some((file) => file.startsWith("demo-assets/"))).toBe(false);
    expect(result.files.some((file) => file.startsWith("public/content/demo/"))).toBe(false);

    const envFiles = result.files.filter((file) => {
      const name = path.posix.basename(file);
      return name !== ".env.example" && envFile.test(name);
    });
    expect(envFiles).toEqual([]);
    expect(result.files).toContain(".env.example");
  }, 120_000);

  it("gitignores every real environment file and keeps only the example", async () => {
    const gitignore = await readFile(path.join(process.cwd(), ".gitignore"), "utf8");
    const lines = gitignore
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    expect(lines).toContain(".env");
    expect(lines).toContain(".env.*");
    expect(lines).toContain("!.env.example");
  });
});
