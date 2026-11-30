import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";
import sharp from "sharp";
import { rawConfig } from "../gym.active.config";
import { gymConfigSchema } from "../src/config/schema";

/**
 * Captures the real WebGL hero as the LCP poster and renders one Open Graph
 * card per route. Requires the dev server: `npm run dev` in another terminal.
 *
 *   npm run capture:hero
 *   CAPTURE_BASE_URL=https://preview.example npm run capture:hero
 */

const config = gymConfigSchema.parse(rawConfig);
const baseUrl = (process.env.CAPTURE_BASE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const publicDir = path.join(process.cwd(), "public");

type OgPage = {
  file: string;
  path: string;
  title: string;
  subtitle: string;
  kind: string;
};

const brand = config.brand.name;

const ogPages: OgPage[] = [
  {
    file: "home.png",
    path: "/",
    title: config.hero.headline,
    subtitle: config.seo.description,
    kind: "Gym website",
  },
  {
    file: "programs.png",
    path: "/programs",
    title: "Programs built around progress",
    subtitle: `Coached programs at ${brand}: strength, conditioning, mobility and more, with a level for every starting point.`,
    kind: "Programs",
  },
  ...config.programs.map((program) => ({
    file: `program-${program.slug}.png`,
    path: `/programs/${program.slug}`,
    title: program.title,
    subtitle: program.description,
    kind: "Program",
  })),
  {
    file: "schedule.png",
    path: "/schedule",
    title: "This week at the gym",
    subtitle: `The weekly class timetable at ${brand}. Filter by class type, check levels and find women-only sessions.`,
    kind: "Timetable",
  },
  {
    file: "pricing.png",
    path: "/pricing",
    title: "Plans that scale with your training",
    subtitle: `Membership plans and prices at ${brand}, in Nigerian naira. Compare what each plan includes and request a free trial.`,
    kind: "Pricing",
  },
  {
    file: "trainers.png",
    path: "/trainers",
    title: "Coaches who know the work",
    subtitle: `Meet the coaches at ${brand}. Clear instruction, small groups and programming that moves at your pace.`,
    kind: "Coaches",
  },
  ...config.trainers.map((trainer) => ({
    file: `trainer-${trainer.slug}.png`,
    path: `/trainers/${trainer.slug}`,
    title: trainer.name,
    subtitle: `${trainer.role}. ${trainer.bio}`,
    kind: "Coach",
  })),
  {
    file: "gallery.png",
    path: "/gallery",
    title: "Inside the gym",
    subtitle: `A look inside ${brand}: the training floor, equipment and spaces.`,
    kind: "Gallery",
  },
  {
    file: "about.png",
    path: "/about",
    title: config.about.title,
    subtitle: config.about.intro,
    kind: "About",
  },
  {
    file: "contact.png",
    path: "/contact",
    title: `Talk to ${brand}`,
    subtitle: `Phone, WhatsApp, email and address for ${brand}. Send a message or ask about a free trial.`,
    kind: "Contact",
  },
  {
    file: "join.png",
    path: "/join",
    title: "Book a free trial",
    subtitle: `Request a free trial or choose a plan at ${brand}. No payment is taken on this site.`,
    kind: "Free trial",
  },
  {
    file: "privacy.png",
    path: "/privacy",
    title: config.legal.privacy.title,
    subtitle: config.legal.privacy.intro,
    kind: "Privacy",
  },
  {
    file: "terms.png",
    path: "/terms",
    title: config.legal.terms.title,
    subtitle: config.legal.terms.intro,
    kind: "Terms",
  },
];

async function ensureServer(): Promise<void> {
  try {
    const response = await fetch(baseUrl, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch {
    throw new Error(
      `Cannot reach ${baseUrl}. Start the dev server with \`npm run dev\` and run this command again.`,
    );
  }
}

async function waitForFonts(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images)
        .filter((image) => !image.complete)
        .map(
          (image) =>
            new Promise<void>((resolve) => {
              image.addEventListener("load", () => resolve(), { once: true });
              image.addEventListener("error", () => resolve(), { once: true });
            }),
        ),
    );
  });
}

async function capturePoster(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 1200 });
  await page.goto(`${baseUrl}/dev/poster`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.waitForSelector('[data-poster-ready="true"]', { timeout: 90_000 });
  await waitForFonts(page);
  await page.waitForTimeout(600);

  const stage = page.locator(".poster-stage");
  const png = await stage.screenshot({ type: "png" });
  const target = path.join(publicDir, config.hero.poster.src.replace(/^\//, ""));
  await mkdir(path.dirname(target), { recursive: true });
  await sharp(png)
    .resize(config.hero.poster.width, config.hero.poster.height, { fit: "cover" })
    .webp({ quality: 86, effort: 6 })
    .toFile(target);
  console.log(`poster   ${config.hero.poster.src}`);
}

async function captureOg(page: Page, item: OgPage): Promise<void> {
  await page.setViewportSize({ width: 1200, height: 630 });
  const params = new URLSearchParams({
    title: item.title,
    subtitle: item.subtitle,
    kind: item.kind,
  });
  await page.goto(`${baseUrl}/dev/og?${params.toString()}`, {
    waitUntil: "networkidle",
    timeout: 60_000,
  });
  await page.waitForSelector('[data-og-ready="true"]', { timeout: 30_000 });
  await waitForFonts(page);
  await page.waitForTimeout(150);

  const png = await page.locator(".og-card").screenshot({ type: "png" });
  const target = path.join(publicDir, "og", item.file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, png);
  console.log(`og       /og/${item.file}  ${item.path}`);
}

async function main(): Promise<void> {
  await ensureServer();

  const browser = await chromium.launch({
    args: ["--enable-unsafe-swiftshader"],
  });
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1200 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  const page = await context.newPage();

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  try {
    await capturePoster(page);

    for (const item of ogPages) {
      await captureOg(page, item);
    }

    const fallback = path.join(publicDir, config.seo.ogImage.src.replace(/^\//, ""));
    if (config.seo.ogImage.src.endsWith(".png")) {
      await mkdir(path.dirname(fallback), { recursive: true });
      await copyFile(path.join(publicDir, "og", "home.png"), fallback);
      console.log(`fallback ${config.seo.ogImage.src} (copy of /og/home.png)`);
    }
  } finally {
    await browser.close();
  }

  if (errors.length > 0) {
    console.warn(`\nBrowser console reported ${errors.length} message(s):`);
    for (const message of errors.slice(0, 8)) console.warn(`  ${message}`);
  }

  console.log(`\nDone: 1 poster and ${ogPages.length} Open Graph images.`);
}

main().catch((error: unknown) => {
  console.error(`\nCapture failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
