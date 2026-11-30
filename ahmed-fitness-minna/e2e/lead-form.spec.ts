import { expect, test } from "@playwright/test";

test.describe("lead form", () => {
  test("sends the entered details and shows the configured success message", async ({ page }) => {
    await page.route("**/api/leads", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }),
    );

    await page.goto("/join");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Phone number").fill("0801 234 5678");
    await page.getByLabel(/Email/).fill("ada@example.com");
    await page.getByLabel(/interested in/i).selectOption("premium");
    await page.getByLabel(/Message/).fill("I would like an evening session.");

    const requestPromise = page.waitForRequest("**/api/leads");
    await page.getByRole("button", { name: "Send request" }).click();
    const request = await requestPromise;

    expect(request.postDataJSON()).toEqual({
      name: "Ada Okafor",
      phone: "0801 234 5678",
      email: "ada@example.com",
      interest: "premium",
      message: "I would like an evening session.",
      website: "",
    });

    await expect(page.getByRole("heading", { name: "Request received." })).toBeVisible();
    await expect(page.getByRole("status")).toContainText("We’ll contact you");
  });

  test("prefills the plan chosen from the pricing page", async ({ page }) => {
    await page.goto("/join?plan=elite");
    await expect(page.getByLabel(/interested in/i)).toHaveValue("elite");
    await expect(page.locator(".join-plan-list .is-selected")).toContainText("Elite");
  });

  test("shows a duplicate message without a second insert", async ({ page }) => {
    await page.route("**/api/leads", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, duplicate: true }),
      }),
    );

    await page.goto("/join");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Phone number").fill("0801 234 5678");
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page.getByRole("status")).toContainText(/already have a recent request/i);
    await expect(page.getByRole("button", { name: "Send another request" })).toBeVisible();
  });

  test("shows server field errors and marks the input invalid", async ({ page }) => {
    await page.route("**/api/leads", (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          message: "Check the highlighted fields and try again.",
          errors: { phone: "Enter a valid phone number." },
        }),
      }),
    );

    await page.goto("/join");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Phone number").fill("123");
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page.getByText("Enter a valid phone number.")).toBeVisible();
    await expect(page.getByLabel("Phone number")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(".form-alert")).toContainText("Check the highlighted fields");
  });

  test("explains rate limiting", async ({ page }) => {
    await page.route("**/api/leads", (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          ok: false,
          message: "Too many requests. Please try again in a few minutes.",
        }),
      }),
    );

    await page.goto("/join");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Phone number").fill("0801 234 5678");
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page.locator(".form-alert")).toContainText("Too many requests");
  });

  test("recovers from a network failure", async ({ page }) => {
    await page.route("**/api/leads", (route) => route.abort());

    await page.goto("/join");
    await page.getByLabel("Full name").fill("Ada Okafor");
    await page.getByLabel("Phone number").fill("0801 234 5678");
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page.locator(".form-alert")).toContainText(/could not reach the server/i);
    await expect(page.getByRole("button", { name: "Send request" })).toBeEnabled();
  });

  test("links to the privacy notice under the submit button", async ({ page }) => {
    await page.goto("/join");
    const privacy = page.getByRole("link", { name: /privacy notice/i });
    await expect(privacy).toHaveAttribute("href", "/privacy");
  });
});
