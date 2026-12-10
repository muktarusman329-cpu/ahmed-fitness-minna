import { expect, test, type Page } from "@playwright/test";

// Whether the enquiry form and the contact block are switched on is CMS state.
// The form contract itself is asserted in full whichever way the switch is set;
// e2e/demo-content.spec.ts drives the seeded fixture where the form is enabled.
async function enquiryState(page: Page) {
  await expect(page.locator("#enquiry, .empty-state__title").first()).toBeVisible();
  const enabled = (await page.locator("#enquiry .form-card").count()) > 0;
  test.info().annotations.push({
    type: "enquiry-state",
    description: enabled ? "enquiry form published" : "enquiry form disabled",
  });
  return enabled;
}

test.describe("public enquiries", () => {
  test("does not display an enquiry form before it is configured", async ({ page }) => {
    await page.goto("/join");
    const enabled = await enquiryState(page);

    if (!enabled) {
      await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
      await expect(page.locator('form[class*="lead-form"]')).toHaveCount(0);
      await expect(page.locator('input[name="name"], textarea[name="message"]')).toHaveCount(0);
      return;
    }

    await expect(page.getByRole("heading", { name: "Send an enquiry" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(1);

    // Every enquiry control carries a programmatic label.
    for (const name of ["Full name", "Phone number", "I’m interested in"]) {
      await expect(page.getByLabel(name)).toBeVisible();
    }
    await expect(page.getByLabel("Message")).toBeVisible();
    await expect(page.locator('input[name="name"]')).toHaveAttribute("required");
    await expect(page.locator('input[name="phone"]')).toHaveAttribute("required");

    // The honeypot stays out of the accessibility tree. The footer enquiry repeats it,
    // so every instance has to carry the same wiring.
    const honeypots = page.locator(".hp-field");
    expect(await honeypots.count()).toBeGreaterThan(0);
    for (const field of await honeypots.all()) {
      await expect(field).toHaveAttribute("aria-hidden", "true");
      await expect(field.locator('input[name="website"]')).toHaveAttribute("tabindex", "-1");
    }
  });

  test("does not offer a contact channel that the gym has not published", async ({ page }) => {
    await page.goto("/contact");
    const unpublished = await page
      .getByRole("heading", { name: "Contact details not published" })
      .isVisible()
      .catch(() => false);

    if (unpublished) {
      await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /send message|whatsapp/i })).toHaveCount(0);
      return;
    }

    // Published channels must resolve; an empty href would render a dead control.
    await expect(page.locator('a[href=""]')).toHaveCount(0);
    const externalLinks = page.locator('a[target="_blank"]');
    expect(await externalLinks.count()).toBeGreaterThan(0);
    for (const link of await externalLinks.all()) {
      await expect(link).toHaveAttribute("rel", /noopener/);
    }
  });
});
