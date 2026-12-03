import { expect, test } from "@playwright/test";

test.describe("published schedule", () => {
  test("shows an empty state while no training times are configured", async ({ page }) => {
    await page.goto("/schedule");

    await expect(page.getByRole("heading", { name: "Schedule not published" })).toBeVisible();
    await expect(page.getByText("Training times have not been configured.")).toBeVisible();
    await expect(page.locator(".schedule-explorer")).toHaveCount(0);
  });

  test("keeps the empty state readable on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/schedule");

    await expect(page.getByRole("heading", { name: "Schedule not published" })).toBeVisible();
    await expect(page.getByText("Training times have not been configured.")).toBeVisible();
  });
});
