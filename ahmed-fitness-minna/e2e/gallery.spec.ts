import { expect, test } from "@playwright/test";

test("does not display unassigned images in the public gallery", async ({ page }) => {
  await page.goto("/gallery");

  await expect(page.getByRole("heading", { name: "No images published" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Open image:/ })).toHaveCount(0);
});
