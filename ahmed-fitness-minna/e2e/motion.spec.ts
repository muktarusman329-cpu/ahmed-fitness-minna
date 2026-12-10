import { expect, test } from "@playwright/test";

// Interaction coverage for the premium motion system. Read-only: these tests
// exercise public pages and never sign in or write data.

test.describe("motion system (public, desktop pointer)", () => {
  // The shared Playwright config forces reduced motion for determinism; these
  // tests exercise the motion paths, so opt back into full motion here.
  test.use({ reducedMotion: "no-preference" });

  test("header gains scrolled state and back-to-top appears and returns to top", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });

    const header = page.locator(".site-header");
    await expect(header).not.toHaveClass(/is-scrolled/);

    const backToTop = page.getByRole("button", { name: "Back to top" });
    await expect(backToTop).toBeHidden();

    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 900);
    await expect(header).toHaveClass(/is-scrolled/);
    await expect(backToTop).toBeVisible();

    await backToTop.click();
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeLessThan(40);
    await expect(backToTop).toBeHidden();
  });

  test("spotlight and companion cursor activate on pointer movement", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const spotlight = page.locator(".cursor-spotlight");
    const ring = page.locator(".site-cursor__ring");

    await expect(spotlight).toHaveCount(1);
    await page.mouse.move(300, 300, { steps: 4 });
    await expect(spotlight).toHaveClass(/is-active/);
    await expect(ring).toHaveClass(/is-active/);

    // Interactive element grows the cursor ring.
    await page.locator(".site-nav a").first().hover();
    await expect(ring).toHaveClass(/is-interactive/);
  });

  test("priority CTAs are magnetic and tilt cards expose rotation vars on hover", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator(".hero__actions .magnetic").first()).toBeVisible();

    const tiltCards = page.locator(".tilt-card");
    const tiltCount = await tiltCards.count();
    test.skip(tiltCount === 0, "No tilt cards on this page/database.");
    const first = tiltCards.first();
    await first.scrollIntoViewIfNeeded();
    const box = (await first.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
    const rx = await first.evaluate((el) => el.style.getPropertyValue("--tilt-rx"));
    const ry = await first.evaluate((el) => el.style.getPropertyValue("--tilt-ry"));
    expect(rx).toMatch(/^-?\d+\.\d{2}deg$/);
    expect(ry).toMatch(/^-?\d+\.\d{2}deg$/);
    expect(rx === "0.00deg" && ry === "0.00deg").toBe(false);
  });

  test("images render through SmartImage wrappers with reserved dimensions", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const smartImages = page.locator("[data-smart-image]");
    await expect(smartImages.first()).toBeVisible();
    const states = await smartImages.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-state")),
    );
    for (const state of states) {
      expect(["idle", "loading", "loaded", "error"]).toContain(state);
    }
    // The hero owns its media layer: `next/image` with `fill` inside a `.hero__media`
    // box that already has height, so nothing shifts when the bitmap lands.
    const heroMedia = page.locator(".hero__media");
    await expect(heroMedia.first()).toBeVisible();
    const box = await heroMedia.first().boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(240);
    await expect(page.locator(".hero__slide-img").first()).toBeVisible();
  });

  test("below-fold reveals activate once and content is visible", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const reveals = page.locator("[data-reveal-root]");
    await expect(reveals.first()).toBeVisible();
    await page.mouse.move(400, 300);
    // Scroll through the page until every deferred reveal has triggered.
    for (let i = 0; i < 20; i++) {
      const pending = await page.locator("[data-reveal='pending']").count();
      if (pending === 0) break;
      await page.mouse.wheel(0, 900);
      await page.waitForTimeout(250);
    }
    await expect(page.locator("[data-reveal='pending']")).toHaveCount(0);
    await expect(reveals.first()).toBeVisible();
  });
});

test.describe("motion system (reduced motion)", () => {
  test.use({ reducedMotion: "reduce" });

  test("spotlight, cursor and reveal hiding are disabled", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await page.mouse.move(300, 300, { steps: 4 });
    await expect(page.locator(".cursor-spotlight")).toHaveCount(0);
    await expect(page.locator(".site-cursor__ring")).toHaveCount(0);
    await page.mouse.wheel(0, 1500);
    await expect(page.locator("[data-reveal='pending']")).toHaveCount(0);
    await expect(page.locator("[data-reveal-root]").first()).toBeVisible();
  });
});
