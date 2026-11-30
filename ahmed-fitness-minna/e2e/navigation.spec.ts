import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test.describe("mobile navigation", () => {
  test("opens the menu, closes with Escape and restores scrolling", async ({ page }) => {
    await page.goto("/");
    const dialog = page.getByRole("dialog", { name: "Site menu" });

    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(dialog).toBeVisible();
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  });

  test("navigates from the menu and closes it", async ({ page }) => {
    await page.goto("/");
    const dialog = page.getByRole("dialog", { name: "Site menu" });

    await page.getByRole("button", { name: "Open menu" }).click();
    await dialog.getByRole("link", { name: "Pricing" }).click();

    await expect(page).toHaveURL(/\/pricing$/);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Pricing" })).toBeVisible();
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  });

  test("marks the current page in the mobile menu", async ({ page }) => {
    await page.goto("/pricing");
    await page.getByRole("button", { name: "Open menu" }).click();

    const dialog = page.getByRole("dialog", { name: "Site menu" });
    await expect(dialog.getByRole("link", { name: "Pricing" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("skip link moves focus to the main content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");

    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await skip.press("Enter");

    await expect(page).toHaveURL(/#main$/);
    await expect(page.locator("main")).toBeFocused();
  });
});

test.describe("desktop navigation", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("marks the current page in the primary navigation", async ({ page }) => {
    await page.goto("/pricing");

    const desktopLink = page.getByRole("navigation", { name: "Primary" }).getByRole("link", {
      name: "Pricing",
    });
    await expect(desktopLink).toHaveAttribute("aria-current", "page");
  });
});
