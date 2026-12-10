import { expect, test, type Page } from "@playwright/test";

// Which plans are published is CMS state, so this suite asserts the invariant
// that must hold in either state. The exact catalogue values live in
// e2e/demo-content.spec.ts, which runs against the seeded fixture database.
const UNPUBLISHED_TITLE = "Membership options not published";
const UNPUBLISHED_BODY = "Pricing and plan details have not been configured.";

async function publishedCardCount(page: Page): Promise<number> {
  await expect(page.locator(".pricing-plans__card, .empty-state__title").first()).toBeVisible();
  const count = await page.locator(".pricing-plans__card").count();
  test.info().annotations.push({
    type: "catalogue-state",
    description: count > 0 ? `${count} published plan(s)` : "no published plan",
  });
  return count;
}

test.describe("public membership catalogue", () => {
  test("renders either a complete catalogue or the unpublished notice", async ({ page }) => {
    await page.goto("/pricing");
    const cardCount = await publishedCardCount(page);

    if (cardCount > 0) {
      await expect(page.locator(".pricing-plans__plan-name").first()).toHaveText(/\S/);
      const amounts = await page.locator(".pricing-plans__amount").allTextContents();
      expect(amounts).toHaveLength(cardCount);
      for (const amount of amounts) {
        expect(amount).toMatch(/^₦[\d,]+$/);
      }
      await expect(page.locator(".pricing-plans__cta")).toHaveCount(cardCount);
      await expect(page.getByRole("heading", { name: UNPUBLISHED_TITLE })).toHaveCount(0);
    } else {
      await expect(page.getByRole("heading", { name: UNPUBLISHED_TITLE })).toBeVisible();
      await expect(page.getByText(UNPUBLISHED_BODY)).toBeVisible();
      await expect(page.locator(".pricing-plans")).toHaveCount(0);
      await expect(page.locator(".pricing-plans__cta")).toHaveCount(0);
    }
  });

  test("never exposes plan workflow states on a public page", async ({ page }) => {
    for (const path of ["/pricing", "/join"]) {
      await page.goto(path);
      await expect(page.getByText(/\b(draft|archived|unpublished)\b/i)).toHaveCount(0);
      await expect(page.locator("[data-plan-status]")).toHaveCount(0);
    }
  });

  test("keeps the join catalogue identical to the pricing page", async ({ page }) => {
    await page.goto("/pricing");
    const pricingCards = await publishedCardCount(page);
    const names = await page.locator(".pricing-plans__plan-name").allTextContents();

    await page.goto("/join");
    await expect(page.locator(".pricing-plans__card")).toHaveCount(pricingCards);
    if (pricingCards > 0) {
      await expect(page.locator(".pricing-plans__plan-name")).toHaveText(names);
      await expect(page.getByRole("link", { name: /^Get membership/ })).toHaveCount(pricingCards);
    }
  });

  test("an unknown plan parameter never becomes a selected membership", async ({ page }) => {
    await page.goto("/join?plan=does-not-exist");
    await publishedCardCount(page);

    await expect(
      page.locator('select[name="interest"] option[value="does-not-exist"]:checked'),
    ).toHaveCount(0);
    await expect(page.locator('[data-selected-plan="does-not-exist"]')).toHaveCount(0);
  });
});
