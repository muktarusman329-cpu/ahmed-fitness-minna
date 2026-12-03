import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const routes = [
  "/",
  "/programs",
  "/schedule",
  "/pricing",
  "/trainers",
  "/gallery",
  "/about",
  "/contact",
  "/join",
  "/privacy",
  "/terms",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/this-page-does-not-exist",
];

async function audit(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const summary = results.violations
    .map((violation) => {
      const targets = violation.nodes.map((node) => node.target.join(" ")).join(" | ");
      return `${violation.id} (${violation.impact ?? "unknown"}): ${violation.help} -> ${targets}`;
    })
    .join("\n");

  expect(results.violations, `${path}\n${summary}`).toEqual([]);
}

test.describe("accessibility", () => {
  test.setTimeout(300_000);

  for (const path of routes) {
    test(`axe: ${path}`, async ({ page }) => {
      await audit(page, path);
    });
  }
});
