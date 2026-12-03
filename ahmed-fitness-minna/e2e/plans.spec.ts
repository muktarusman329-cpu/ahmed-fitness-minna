import { expect, test } from "@playwright/test";

test.describe("membership information", () => {
  test("does not display unpublished pricing or plan details", async ({ page }) => {
    await page.goto("/pricing");

    await expect(
      page.getByRole("heading", { name: "Membership options not published" }),
    ).toBeVisible();
    await expect(page.getByText("Pricing and plan details have not been configured.")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Choose / })).toHaveCount(0);
  });

  test("does not imply a plan was selected when membership details are unpublished", async ({
    page,
  }) => {
    await page.goto("/join?plan=unknown");

    await expect(
      page.getByRole("heading", { name: "Membership information not published" }),
    ).toBeVisible();
    await expect(page.getByText("Membership options and enquiry details have not been configured."))
      .toBeVisible();
  });
});
