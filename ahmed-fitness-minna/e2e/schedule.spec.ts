import { expect, test } from "@playwright/test";

test.describe("schedule filters", () => {
  test("filters by class type, women-only sessions and clears back to all", async ({ page }) => {
    await page.goto("/schedule");

    const count = page.locator(".schedule-count");
    await expect(count).toHaveText("12 sessions");

    await page.getByLabel("Class type").selectOption("boxing-basics");
    await expect(count).toHaveText("1 session");
    await expect(page.getByRole("heading", { name: "Boxing Basics" })).toHaveCount(1);

    await page.getByLabel("Women-only sessions").check();
    await expect(count).toHaveText("0 sessions");

    await page.getByRole("button", { name: "Clear filters" }).first().click();
    await expect(count).toHaveText("12 sessions");
    await expect(page.getByLabel("Class type")).toHaveValue("all");
    await expect(page.getByLabel("Women-only sessions")).not.toBeChecked();
  });

  test("filters to the two women-only strength sessions", async ({ page }) => {
    await page.goto("/schedule");
    await page.getByLabel("Women-only sessions").check();

    await expect(page.locator(".schedule-count")).toHaveText("2 sessions");
    await expect(page.getByRole("heading", { name: "Women’s Strength" })).toHaveCount(2);
  });
});

test.describe("schedule on mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("switches days with tabs and the arrow keys", async ({ page }) => {
    await page.goto("/schedule");

    const panel = page.getByRole("tabpanel");
    await expect(page.getByRole("heading", { level: 2, name: "Monday" })).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Strength Foundations" })).toBeVisible();

    const monday = page.getByRole("tab", { name: /Mon/ });
    const tuesday = page.getByRole("tab", { name: /Tue/ });
    await expect(monday).toHaveAttribute("aria-selected", "true");

    await tuesday.click();
    await expect(page.getByRole("tabpanel").getByRole("heading", { level: 2 })).toHaveText(
      "Tuesday",
    );
    await expect(page.getByRole("tabpanel").getByText("Women’s Strength")).toBeVisible();

    await tuesday.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: /Wed/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel").getByRole("heading", { level: 2 })).toHaveText(
      "Wednesday",
    );

    await page.keyboard.press("Home");
    await expect(monday).toHaveAttribute("aria-selected", "true");
  });

  test("shows an empty day message after filtering", async ({ page }) => {
    await page.goto("/schedule");
    await page.getByLabel("Class type").selectOption("boxing-basics");

    await page.getByRole("tab", { name: /Mon/ }).click();
    await expect(page.getByText("No sessions match on Monday.")).toBeVisible();

    await page.getByRole("button", { name: "Clear filters" }).last().click();
    await expect(page.getByRole("tabpanel").getByText("Strength Foundations")).toBeVisible();
  });
});
