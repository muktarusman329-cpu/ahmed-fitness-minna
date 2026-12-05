import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs/promises";

const BASE = "http://localhost:3010";
const OUT = "C:/Users/mukta/ahmed-fitness-minna/.shots/hero";

const viewports = [
  ["1440", { width: 1440, height: 900 }],
  ["1024", { width: 1024, height: 768 }],
  ["768", { width: 768, height: 1024 }],
  ["390", { width: 390, height: 844 }],
];

await fs.mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const report = [];

for (const [label, viewport] of viewports) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text().slice(0, 200));
  });
  page.on("pageerror", (err) => errors.push(String(err).slice(0, 200)));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle", timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const img = document.querySelector(".hero__athlete-img");
    return img && img.complete && img.naturalWidth > 0;
  }, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `hero-${label}.png`) });
  const metrics = await page.evaluate(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    return {
      viewport: { w: innerWidth, h: innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
      overflowX: document.documentElement.scrollWidth > innerWidth,
      header: rect(".site-header"),
      hero: rect(".hero"),
      h1: rect("#hero-title"),
      subtext: rect(".hero__subtext"),
      actions: rect(".hero__actions"),
      athlete: rect(".hero__athlete"),
      athleteImg: rect(".hero__athlete-img"),
      athleteSrc: document.querySelector(".hero__athlete-img")?.getAttribute("src"),
      banner: rect(".demo-banner"),
      headerBg: getComputedStyle(document.querySelector(".site-header")).backgroundColor,
      heroBg: getComputedStyle(document.querySelector(".hero")).backgroundColor,
    };
  });
  report.push({ label, metrics, errors });
  await context.close();
}

await browser.close();
await fs.writeFile(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
