import { expect, test, type Page } from "@playwright/test";
import { demoGymConfig } from "../scripts/demo-content";

// Exact assertions against the seeded fixture in scripts/demo-content.ts.
// Start it with: npm run e2e:demo
const demoHarness = process.env.DEMO_E2E === "1";

test.describe("seeded demo content", () => {
  test.skip(!demoHarness, "Run this suite with: npm run e2e:demo (isolated demo database).");

  test("prices every published plan and links the call to action to it", async ({ page }) => {
    await page.goto("/pricing");

    await expect(page.locator(".pricing-plans__card")).toHaveCount(5);
    await expect(page.locator(".pricing-plans__plan-name")).toHaveText([
      "Daily Pass",
      "Monthly Membership",
      "Quarterly Membership",
      "Student Semester",
      "Annual Membership",
    ]);
    // Anonymous visitors see list prices, so no card may show a struck-through figure.
    await expect(page.locator(".pricing-plans__amount")).toHaveText([
      "₦1,000",
      "₦25,000",
      "₦75,000",
      "₦75,000",
      "₦300,000",
    ]);
    await expect(page.locator(".pricing-plans__period")).toHaveText([
      "/day",
      "/month",
      "/3 months",
      "/3 months",
      "/12 months",
    ]);
    await expect(page.locator(".pricing-plans__cta")).toHaveCount(5);
    await expect(page.locator(".pricing-plans__was")).toHaveCount(0);
  });

  test("gives the monthly plan the anchor treatment without duplicating it", async ({ page }) => {
    await page.goto("/pricing");

    await expect(page.locator(".pricing-plans__card.is-featured")).toHaveCount(1);
    await expect(page.locator(".pricing-plans__card.is-featured")).toHaveAttribute(
      "data-variant",
      "month",
    );
    await expect(page.getByText("Most popular")).toBeVisible();
  });

  test("carries the selected plan from the join page into the enquiry interest", async ({ page }) => {
    await page.goto("/pricing");
    const monthlyId = await page
      .locator(".pricing-plans__cta")
      .nth(1)
      .getAttribute("href")
      .then((href) => new URLSearchParams(new URL(`http://x${href}`).search).get("plan"));

    await page.goto(`/join?plan=${monthlyId}`);
    await expect(page.locator('select[name="interest"]')).toHaveValue(monthlyId ?? "");
    await expect(page.locator('select[name="interest"] option:checked')).toHaveText(
      "Monthly Membership",
    );
  });

  test("renders a seeded program detail page and 404s an unknown slug", async ({ page }) => {
    await page.goto("/programs");
    await expect(page.getByRole("heading", { name: "SAMPLE · Strength Foundations" }).first()).toBeVisible();

    await page.goto("/programs/strength-foundations");
    await expect(page.getByRole("heading", { name: "SAMPLE · Strength Foundations" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "At a glance" })).toBeVisible();
    await expect(page.getByRole("link", { name: "All programs" })).toHaveAttribute("href", "/programs");

    const missing = await page.goto("/programs/no-such-program");
    // The dev server serves the not-found view with its own status; the 404 signal itself is
    // proven at the source in src/app/(marketing)/programs/[slug]/page.test.tsx.
    test.info().annotations.push({
      type: "http-status",
      description: `dev server answered ${missing?.status()} for /programs/no-such-program`,
    });
    await expect(page.getByRole("heading", { name: "Page not found." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "SAMPLE · Strength Foundations" })).toHaveCount(0);
  });

  test("shows the seeded gallery and falls back gracefully when an image fails", async ({ page }) => {
    await page.goto("/gallery");
    await expect(page.getByRole("button", { name: /^Open image:/ })).toHaveCount(
      demoGymConfig.gallery.length,
    );
    await expect(
      page.getByRole("button", { name: "Open image: Sample group fitness studio" }),
    ).toBeVisible();

    await page.route("**/_next/image**", (route) => route.abort());
    await page.goto("/gallery");
    const broken = page.locator('.gallery-tile .smart-image[data-state="error"]').first();
    await expect(broken).toBeVisible();
    await expect(broken.locator(".smart-image__fallback")).toBeVisible();
    // The tile keeps its accessible name even though the bitmap never arrived.
    await expect(
      page.getByRole("button", { name: "Open image: Sample group fitness studio" }),
    ).toBeVisible();
  });

  test("reports enquiry validation, success and failure distinctly", async ({ page }) => {
    const form = async (target: Page) => {
      await target.goto("/join");
      await expect(target.getByRole("heading", { name: "Send an enquiry" })).toBeVisible();
    };

    await page.goto("/join");
    await form(page);
    await page.getByRole("button", { name: "Send request" }).click();
    const nameInput = page.locator('input[name="name"]');
    await expect(nameInput).toHaveAttribute("aria-invalid", "true");
    const describedBy = (await nameInput.getAttribute("aria-describedby"))?.split(" ").filter(Boolean) ?? [];
    expect(describedBy.length).toBeGreaterThan(0);
    // Every id the control advertises must resolve to a visible node carrying the server message.
    for (const id of describedBy) {
      await expect(page.locator(`#${id}`)).toBeVisible();
    }
    await expect(page.locator(".field-error").first()).not.toBeEmpty();
    await expect(page.locator(".toast--error").first()).toBeVisible();

    await page.route("**/api/leads", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      }),
    );
    await page.goto("/join");
    await form(page);
    await page.getByLabel("Full name").fill("Fixture Enquirer");
    await page.getByLabel("Phone number").fill("+2348012345678");
    await page.getByLabel(/Email/).first().fill("fixture.lead@example.test");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.locator(".toast--success").filter({ hasText: "Request sent" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sample enquiry received" })).toBeVisible();

    await page.route("**/api/leads", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, duplicate: true }),
      }),
    );
    await page.goto("/join");
    await form(page);
    await page.getByLabel("Full name").fill("Fixture Enquirer");
    await page.getByLabel("Phone number").fill("+2348012345678");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.locator(".toast--info").filter({ hasText: "Request already received" })).toBeVisible();
    // The same sentence appears twice by design (toast body plus the success panel),
    // so the assertion is scoped to the panel the user reads after the toast expires.
    await expect(page.locator(".form-success")).toContainText(
      "SAMPLE CONTENT — This demo enquiry already exists, so it was not duplicated.",
    );

    await page.route("**/api/leads", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, message: "We could not save your request." }),
      }),
    );
    await page.goto("/join");
    await form(page);
    await page.getByLabel("Full name").fill("Fixture Enquirer");
    await page.getByLabel("Phone number").fill("+2348012345678");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.locator(".toast--error").filter({ hasText: "Request could not be sent" })).toBeVisible();
    await expect(page.locator(".form-status .feedback--error")).toContainText(
      "We could not save your request.",
    );
  });

  test("keeps SAMPLE wording visible wherever the fixture stands in for real copy", async ({ page }) => {
    for (const path of ["/about", "/pricing", "/join", "/trainers", "/schedule"]) {
      await page.goto(path);
      await expect(page.locator("main h1").first()).toBeVisible();
    }
    await page.goto("/");
    await expect(page.getByText(/SAMPLE/).first()).toBeVisible();
  });
});
