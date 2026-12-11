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

  test("every pricing card links to sign-up for its own plan", async ({ page }) => {
    await page.goto("/pricing", { waitUntil: "networkidle" });
    const cards = page.locator(".pricing-plans__card");
    const total = await cards.count();
    if (total === 0) {
      // No published plan is a CMS state: the grid is replaced by the empty state. Assert that
      // contract, then report the interaction as unexercised instead of passing vacuously.
      await expect(page.getByRole("heading", { name: "Membership options not published" })).toBeVisible();
      test.skip(true, "No published membership plans in this database.");
      return;
    }

    await expect(page.locator(".pricing-plans__grid")).toHaveAttribute(
      "data-count",
      // The grid announces the capped column count the stylesheet lays out, which is five.
      String(Math.min(total, 5)),
    );

    const hrefs = new Set<string>();
    for (let index = 0; index < total; index += 1) {
      const card = cards.nth(index);
      const cta = card.locator(".pricing-plans__cta");
      // textContent, not innerText: the card heading is upper-cased by CSS, and the accessible
      // name is built from the stored plan name.
      const planName = (await card.locator("h3").textContent())?.trim() ?? "";
      expect(planName).not.toBe("");

      const href = await cta.getAttribute("href");
      // One click, straight to sign-up, with the plan still attached. This pinned the two-click
      // route through /join; the intermediate catalogue is no longer part of the journey.
      expect(href, `card ${index} href`).toMatch(/^\/register\?next=%2Fmembership&plan=[0-9a-f]{24}$/);
      hrefs.add(href ?? "");

      // The shared link label is the same on every card, so the plan name has to travel with it.
      await expect(cta).toHaveAccessibleName(`Get membership — ${planName}`);
    }
    expect(hrefs.size).toBe(total);

    // The feature ribbon is rendered by the card that carries the feature class, never orphaned.
    expect(await page.locator(".pricing-plans__ribbon").count()).toBe(
      await page.locator(".pricing-plans__card.is-featured").count(),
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
    // Two distinct live regions: the summary panel and the per-field message the wrapping Field
    // renders for the control. Exactly two also proves the field message is not duplicated.
    await expect(form.getByRole("alert")).toHaveCount(2);
    await expect(form.locator(".feedback--error")).toContainText("Please correct the highlighted fields.");
    await expect(form.locator(".field-error")).toContainText("Enter a valid email address.");
    await expect(form.getByRole("button", { name: "Send request" })).toBeEnabled();
  });
});
