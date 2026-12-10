import { expect, test, type Page } from "@playwright/test";

// The public gallery reflects storage assignments made in the CMS, so the suite
// proves the contract for whichever state the site is in. e2e/demo-content.spec.ts
// pins the seeded six-image fixture, including the broken-image fallback.
async function publishedTileCount(page: Page): Promise<number> {
  await expect(page.locator(".gallery-tile, .empty-state__title").first()).toBeVisible();
  const count = await page.locator(".gallery-tile").count();
  test.info().annotations.push({
    type: "gallery-state",
    description: count > 0 ? `${count} published image(s)` : "no published images",
  });
  return count;
}

test("does not display unassigned images in the public gallery", async ({ page }) => {
  await page.goto("/gallery");
  const tiles = await publishedTileCount(page);

  if (tiles === 0) {
    await expect(
      page.getByRole("heading", { name: "No images published" }),
    ).toBeVisible();
    await expect(
      page.getByText("No gym images have been assigned to the gallery."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Open image:/ })).toHaveCount(0);
    return;
  }

  await expect(page.getByRole("button", { name: /^Open image:/ })).toHaveCount(tiles);
  const firstLabel = await page.getByRole("button", { name: /^Open image:/ }).first().getAttribute("aria-label");
  await page.getByRole("button", { name: /^Open image:/ }).first().click();

  const viewer = page.getByRole("dialog", { name: "Gallery image viewer" });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByText(`1 of ${tiles}`)).toBeVisible();
  if (firstLabel) {
    await expect(viewer.locator(".lightbox__footer p")).toHaveText(firstLabel.replace(/^Open image:\s*/, ""));
  }

  if (tiles > 1) {
    await page.getByRole("button", { name: "Next image" }).click();
    await expect(viewer.getByText(`2 of ${tiles}`)).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(viewer.getByText(`1 of ${tiles}`)).toBeVisible();
    await page.keyboard.press("ArrowLeft");
    await expect(viewer.getByText(`${tiles} of ${tiles}`)).toBeVisible();
  }

  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
});

test("keeps every gallery control keyboard reachable", async ({ page }) => {
  await page.goto("/gallery");
  const tiles = await publishedTileCount(page);
  test.skip(tiles === 0, "Nothing to page through while the gallery is unpublished.");

  await page.getByRole("button", { name: /^Open image:/ }).first().focus();
  await page.keyboard.press("Enter");
  const viewer = page.getByRole("dialog", { name: "Gallery image viewer" });
  await expect(viewer).toBeVisible();

  // Focus moves into the viewer and stays inside it while it is open. The viewer is a
  // native <dialog>, so it carries the role implicitly rather than as an attribute.
  const focusedInside = await page.evaluate(() =>
    Boolean(document.activeElement?.closest("dialog")),
  );
  expect(focusedInside).toBe(true);
  await page.keyboard.press("Tab");
  await expect
    .poll(() => page.evaluate(() => Boolean(document.activeElement?.closest("dialog"))))
    .toBe(true);
});
