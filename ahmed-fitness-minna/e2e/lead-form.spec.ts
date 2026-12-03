import { expect, test } from "@playwright/test";

test.describe("public enquiries", () => {
  test("does not display an enquiry form before it is configured", async ({
    page,
  }) => {
    await page.goto("/join");
    await expect(
      page.getByRole("heading", { name: "Membership information not published" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);

    await page.goto("/contact");
    await expect(page.getByRole("heading", { name: "Contact details not published" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
  });
});
