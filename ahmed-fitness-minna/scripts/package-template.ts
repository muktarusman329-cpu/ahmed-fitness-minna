import { spawnSync } from "node:child_process";
import { access, copyFile, mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";

const repoRoot = process.cwd();
const stagingRoot = path.join(repoRoot, ".template-package");
const stagingDir = path.join(stagingRoot, "gym-site-template");
const archivePath = path.join(repoRoot, "template-package.tar.gz");

const excludedDirectories = new Set([
  "node_modules",
  ".next",
  ".git",
  ".vercel",
  ".playwright-artifacts",
  "playwright-report",
  "test-results",
  ".shots",
  ".template-package",
  "coverage",
  "demo-assets",
]);

const excludedFiles = new Set([
  ".DS_Store",
  "Thumbs.db",
  "next-env.d.ts",
  "tsconfig.tsbuildinfo",
  "gym.demo.config.ts",
  "gym.active.config.ts",
  "template-package.tar.gz",
]);

const textExtensions = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".txt",
  ".yml",
  ".yaml",
  ".css",
  ".html",
  ".svg",
  ".example",
]);

export const FORBIDDEN_STRINGS = [
  ["Apex", "Demo", "Gym"].join(" "),
  ["apex", "demo", "example"].join("") + ".example",
];

async function exists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

function toPosix(value: string): string {
  return value.split(path.sep).join("/");
}

type ManifestShape = {
  images?: {
    original?: { file?: string };
    processed?: { files?: { file?: string }[]; publicFile?: string };
    extraPublicFiles?: string[];
  }[];
};

async function manifestExclusions(): Promise<string[]> {
  const manifestFile = path.join(repoRoot, "demo-assets", "manifest.json");
  if (!(await exists(manifestFile))) return [];
  const manifest = JSON.parse(await readFile(manifestFile, "utf8")) as ManifestShape;
  const excluded: string[] = [];
  for (const image of manifest.images ?? []) {
    if (image.original?.file) excluded.push(toPosix(image.original.file));
    for (const file of image.processed?.files ?? []) {
      if (file.file) excluded.push(toPosix(file.file));
    }
    if (image.processed?.publicFile) {
      excluded.push(image.processed.publicFile.replace(/^\/+/, ""));
    }
    for (const file of image.extraPublicFiles ?? []) {
      excluded.push(file.replace(/^\/+/, ""));
    }
  }
  return excluded;
}

function isExcluded(
  relative: string,
  name: string,
  manifestPaths: Set<string>,
): boolean {
  if (excludedFiles.has(name)) return true;
  if (name.startsWith(".env.") && name !== ".env.example") return true;
  if (name === ".env" || name === ".env.local") return true;
  if (relative === "public/content/demo" || relative.startsWith("public/content/demo/")) {
    return true;
  }
  if (manifestPaths.has(relative)) return true;
  return false;
}

async function collect(
  directory: string,
  manifestPaths: Set<string>,
): Promise<string[]> {
  const files: string[] = [];
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    const relative = toPosix(path.relative(repoRoot, absolute));
    if (entry.isDirectory()) {
      if (excludedDirectories.has(entry.name)) continue;
      files.push(...(await collect(absolute, manifestPaths)));
      continue;
    }
    if (!entry.isFile()) continue;
    if (isExcluded(relative, entry.name, manifestPaths)) continue;
    files.push(relative);
  }
  return files;
}

async function findForbidden(files: string[]): Promise<{ file: string; value: string }[]> {
  const violations: { file: string; value: string }[] = [];
  for (const relative of files) {
    const absolute = path.join(repoRoot, relative);
    const extension = path.extname(relative);
    if (!textExtensions.has(extension) && path.basename(relative) !== ".env.example") {
      continue;
    }
    const buffer = await readFile(absolute);
    if (buffer.length > 2_000_000) continue;
    const text = buffer.toString("utf8");
    for (const value of FORBIDDEN_STRINGS) {
      if (text.includes(value)) violations.push({ file: relative, value });
    }
  }
  return violations;
}

export type PackageResult = {
  stagingDir: string;
  archivePath: string | null;
  files: string[];
  violations: { file: string; value: string }[];
};

export async function buildTemplatePackage(options: { archive?: boolean } = {}): Promise<PackageResult> {
  if (!stagingDir.startsWith(path.join(repoRoot, ".template-package") + path.sep)) {
    throw new Error("Refusing to clean a staging directory outside .template-package.");
  }
  await rm(stagingRoot, { recursive: true, force: true });
  await mkdir(stagingDir, { recursive: true });

  const manifestPaths = new Set(await manifestExclusions());
  const files = await collect(repoRoot, manifestPaths);

  const collisions = files.filter((file) => manifestPaths.has(file));
  if (collisions.length > 0) {
    throw new Error(`Demo files were not excluded: ${collisions.join(", ")}`);
  }

  for (const relative of files) {
    const destination = path.join(stagingDir, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(repoRoot, relative), destination);
  }

  const violations = await findForbidden(files);
  let archive: string | null = null;
  if (options.archive !== false) {
    const result = spawnSync(
      "tar",
      ["-czf", "template-package.tar.gz", "-C", ".template-package", "gym-site-template"],
      { cwd: repoRoot, stdio: "pipe" },
    );
    if (result.status === 0) {
      archive = archivePath;
    } else {
      console.warn("warning: could not create template-package.tar.gz; the staging directory is complete.");
    }
  }

  return { stagingDir, archivePath: archive, files, violations };
}

async function main(): Promise<void> {
  const result = await buildTemplatePackage();
  const demoFiles = result.files.filter((file) => file.startsWith("public/content/demo/"));
  console.log(`template ${result.files.length} files`);
  console.log(`staging  ${result.stagingDir}`);
  if (result.archivePath) console.log(`archive  ${result.archivePath}`);
  console.log(`demo public files in package: ${demoFiles.length}`);
  console.log(`forbidden demo strings: ${result.violations.length}`);
  if (result.violations.length > 0) {
    for (const violation of result.violations) {
      console.error(`  ${violation.file}: contains forbidden demo text`);
    }
    console.error("\nPackaging refused: demo-only content leaked into the template.");
    process.exit(1);
  }
  console.log("\nTemplate package verified: no demo config, assets or brand strings.");
}

if (process.argv[1] && path.basename(process.argv[1]) === "package-template.ts") {
  main().catch((error: unknown) => {
    console.error(
      `\nPackaging failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  });
}
