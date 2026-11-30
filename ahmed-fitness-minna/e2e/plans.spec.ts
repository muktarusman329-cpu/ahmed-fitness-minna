import { expect, test } from "@playwright/test";

test.describe("plan selection", () => {
  test("previews plans with keyboard and pointer while keeping the HTML radios in charge", async ({
    page,
  }) => {
    await page.goto("/");

    const plansPanel = page.locator(".scene-panel--plans");
    // Reduced motion (the suite default) keeps this section on the CSS/HTML fallback.
    await expect(plansPanel).toHaveAttribute("data-scene-state", "poster");

    const selected = page.locator('input[name="plan-preview"]:checked');
    await expect(selected).toHaveValue("premium");
    await expect(page.getByText("Previewing Premium: 4 plates per side.")).toBeVisible();
    await expect(plansPanel.locator(".plate-fallback__plate")).toHaveCount(4);

    const premium = page.locator('input[name="plan-preview"][value="premium"]');
    await premium.focus();
    await page.keyboard.press("ArrowDown");

    await expect(page.locator('input[name="plan-preview"]:checked')).toHaveValue("elite");
    await expect(page.getByText("Previewing Elite: 5 plates per side.")).toBeVisible();
    await expect(plansPanel.locator(".plate-fallback__plate")).toHaveCount(5);

    const basic = page.locator('input[name="plan-preview"][value="basic"]');
    await basic.focus();
    await page.keyboard.press("Space");
    await expect(page.getByText("Previewing Basic: 3 plates per side.")).toBeVisible();
    await expect(plansPanel.locator(".plate-fallback__plate")).toHaveCount(3);
  });

  test("every plan offers a join link that carries the choice forward", async ({ page }) => {
    await page.goto("/pricing");

    await expect(page.getByRole("link", { name: "Choose Basic" })).toHaveAttribute(
      "href",
      "/join?plan=basic",
    );
    await expect(page.getByRole("link", { name: "Choose Premium" })).toHaveAttribute(
      "href",
      "/join?plan=premium",
    );
    await expect(page.getByRole("link", { name: "Choose Elite" })).toHaveAttribute(
      "href",
      "/join?plan=elite",
    );
  });
});
