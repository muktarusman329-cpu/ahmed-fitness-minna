import { expect, test } from "@playwright/test";

// Read-only interaction coverage for public pages. No test here writes data:
// the lead-form case intercepts /api/leads and fulfils it locally.

test.describe("public interactions", () => {
  test("gallery lightbox opens, navigates and closes by button and Escape", async ({ page }) => {
    await page.goto("/gallery", { waitUntil: "networkidle" });
    const tiles = page.locator(".gallery-grid .gallery-tile__button");
    const count = await tiles.count();
    test.skip(count === 0, "No gallery images in this database.");

    await tiles.first().click();
    const dialog = page.locator("dialog.lightbox");
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".lightbox__count")).toHaveText(`1 of ${count}`);

    if (count > 1) {
      await dialog.getByRole("button", { name: "Next image" }).click();
      await expect(dialog.locator(".lightbox__count")).toHaveText(`2 of ${count}`);
      await dialog.getByRole("button", { name: "Previous image" }).click();
      await expect(dialog.locator(".lightbox__count")).toHaveText(`1 of ${count}`);
      await page.keyboard.press("ArrowRight");
      await expect(dialog.locator(".lightbox__count")).toHaveText(`2 of ${count}`);
    }

    await dialog.getByRole("button", { name: "Close gallery" }).click();
    await expect(dialog).toBeHidden();

    await tiles.first().click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("faq search filters, clears and restores results", async ({ page }) => {
    await page.goto("/faq", { waitUntil: "networkidle" });
    const items = page.locator(".faq-searchable__item");
    const total = await items.count();
    test.skip(total === 0, "No FAQ entries in this database.");

    const search = page.getByLabel("Search questions");
    await search.fill("zzzz-no-such-question");
    await expect(page.locator(".faq-searchable__empty")).toBeVisible();
    await expect(page.locator(".faq-searchable__count")).toContainText("Showing 0 of");

    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(items).toHaveCount(total);
    await expect(search).toHaveValue("");

    await search.fill("zzzz-no-such-question");
    await search.press("Escape");
    await expect(items).toHaveCount(total);
  });

  test("schedule class filter and women-only toggle change results and reset", async ({ page }) => {
    await page.goto("/schedule", { waitUntil: "networkidle" });
    test.skip((await page.locator(".schedule-explorer").count()) === 0, "Schedule not published in this database.");
    const counter = page.locator(".schedule-count");
    await expect(counter).toBeVisible();
    const initial = await counter.innerText();
    const sessionCount = async () =>
      Number.parseInt((await counter.innerText()).split(" ")[0] ?? "0", 10);

    const classSelect = page.getByLabel("Class type");
    const options = await classSelect.locator("option").evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLOptionElement).value),
    );
    test.skip(options.length < 2, "No class types configured in this database.");

    await classSelect.selectOption(options[1]);
    await expect(page.getByRole("button", { name: "Clear filters" })).toBeVisible();
    const filtered = await sessionCount();
    const all = Number.parseInt(initial.split(" ")[0] ?? "0", 10);
    expect(filtered).toBeLessThanOrEqual(all);

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(counter).toHaveText(initial);

    await page.getByLabel("Women-only sessions").check();
    await expect(page.getByRole("button", { name: "Clear filters" })).toBeVisible();
    expect(await sessionCount()).toBeLessThanOrEqual(all);
  });

  test("schedule mobile day tabs switch days with click and arrow keys", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/schedule", { waitUntil: "networkidle" });
    test.skip((await page.locator(".schedule-explorer").count()) === 0, "Schedule not published in this database.");
    const tabs = page.getByRole("tab");
    await tabs.first().waitFor({ timeout: 10_000 }).catch(() => {});
    const total = await tabs.count();
    test.skip(total < 2, "Compact day tabs are not rendered.");

    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "false");

    await tabs.nth(1).focus();
    await page.keyboard.press("ArrowRight");
    const next = tabs.nth((1 + 1) % total);
    await expect(next).toBeFocused();
    await expect(next).toHaveAttribute("aria-selected", "true");
  });

  test("pricing plan selection updates the join link", async ({ page }) => {
    await page.goto("/pricing", { waitUntil: "networkidle" });
    const radios = page.locator('input[name="pricing-plan"]');
    const cards = page.locator(".pricing-picker__plan");
    const total = await radios.count();
    test.skip(total < 2 || (await cards.count()) < 2, "Fewer than two plans configured.");

    const secondSlug = await radios.nth(1).getAttribute("value");
    await cards.nth(1).click();
    await expect(radios.nth(1)).toBeChecked();
    await expect(page.locator(".pricing-picker__cta")).toHaveAttribute(
      "href",
      new RegExp(`(^|/)join\\?plan=${secondSlug}(&|$)`),
    );
  });

  test("lead form renders server validation errors without a live request", async ({ page }) => {
    await page.route("**/api/leads", (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          message: "Please correct the highlighted fields.",
          errors: { email: "Enter a valid email address." },
        }),
      }),
    );

    await page.goto("/contact", { waitUntil: "networkidle" });
    const form = page.locator("form.lead-form").first();
    test.skip((await form.count()) === 0, "Lead form not present.");

    await form.getByRole("button", { name: "Send request" }).click();
    await expect(form.getByRole("alert")).toContainText("Please correct the highlighted fields.");
    await expect(form.locator(".field-error")).toContainText("Enter a valid email address.");
    await expect(form.getByRole("button", { name: "Send request" })).toBeEnabled();
  });
});
