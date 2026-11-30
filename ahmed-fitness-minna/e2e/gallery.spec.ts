import { expect, test } from "@playwright/test";

test.describe("gallery", () => {
  test("opens the lightbox, pages with the keyboard and closes", async ({ page }) => {
    await page.goto("/gallery");

    await page.getByRole("button", { name: /^Open image:/ }).first().click();
    const dialog = page.getByRole("dialog", { name: "Gallery image viewer" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("1 of 6")).toBeVisible();
    await expect(dialog.getByRole("img")).toHaveAttribute("alt", /violet placeholder/i);

    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByText("2 of 6")).toBeVisible();
    await expect(dialog.getByRole("img")).toHaveAttribute("alt", /navy placeholder/i);

    await page.keyboard.press("ArrowLeft");
    await expect(dialog.getByText("1 of 6")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  });

  test("the next button and close button work", async ({ page }) => {
    await page.goto("/gallery");

    await page.getByRole("button", { name: /^Open image:/ }).nth(2).click();
    const dialog = page.getByRole("dialog", { name: "Gallery image viewer" });
    await expect(dialog.getByText("3 of 6")).toBeVisible();

    await dialog.getByRole("button", { name: "Next image" }).click();
    await expect(dialog.getByText("4 of 6")).toBeVisible();

    await dialog.getByRole("button", { name: "Close gallery" }).click();
    await expect(dialog).toBeHidden();
  });
});
