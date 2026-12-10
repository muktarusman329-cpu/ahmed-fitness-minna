import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const widths = [375, 430, 768, 1366, 1920];

test.describe("shared UI primitives", () => {
  test("tabs follow the ARIA pattern and move focus with the arrow keys", async ({ page }) => {
    await page.goto("/ui-gallery", { waitUntil: "networkidle" });

    const tablist = page.getByRole("tablist", { name: "Gallery panel" });
    await expect(tablist).toBeVisible();

    const overview = page.getByRole("tab", { name: "Overview" });
    const schedule = page.getByRole("tab", { name: "Schedule" });
    await expect(overview).toHaveAttribute("aria-selected", "true");
    await expect(overview).toHaveAttribute("tabindex", "0");
    await expect(schedule).toHaveAttribute("tabindex", "-1");
    // The gallery carries three tablists, so the single-panel rule is asserted for this one:
    // a panel is named by the tab that opens it, and an unselected tab has no panel in the DOM.
    await expect(page.getByRole("tabpanel", { name: "Overview" })).toHaveCount(1);
    await expect(page.getByRole("tabpanel", { name: "Schedule" })).toHaveCount(0);

    // Dev-mode hydration can lag the first keystroke, so the whole interaction retries.
    await expect(async () => {
      await overview.focus();
      await page.keyboard.press("ArrowRight");
      await expect(schedule).toHaveAttribute("aria-selected", "true", { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect(schedule).toBeFocused();

    // "Archived" is disabled, so End has to stop on the last selectable tab instead.
    await page.keyboard.press("End");
    const notes = page.getByRole("tab", { name: "Notes" });
    const archived = page.getByRole("tab", { name: "Archived" });
    await expect(notes).toHaveAttribute("aria-selected", "true");
    await expect(notes).toBeFocused();
    await expect(archived).toBeDisabled();
    await expect(archived).toHaveAttribute("aria-selected", "false");

    const panelId = await notes.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    const panel = page.getByRole("tabpanel", { name: "Notes" });
    await expect(panel).toHaveCount(1);
    await expect(panel).toHaveId(panelId ?? "");
    await expect(page.getByRole("tabpanel", { name: "Overview" })).toHaveCount(0);
  });

  test("field errors reach the control and the live region", async ({ page }) => {
    await page.goto("/ui-gallery", { waitUntil: "networkidle" });

    // "Select with error" also contains this label, so the match has to be exact.
    const broken = page.getByLabel("With error", { exact: true });
    await expect(broken).toHaveAttribute("aria-invalid", "true");
    const describedBy = await broken.getAttribute("aria-describedby");
    expect(describedBy).toContain("gallery-error-error");
    await expect(page.locator(`#${describedBy}`)).toHaveText("Enter a phone number we can reach.");
    await expect(page.getByRole("alert").filter({ hasText: "Enter a phone number" })).toBeVisible();
  });

  test("dialog owns its accessible name, description and escape key", async ({ page }) => {
    await page.goto("/ui-gallery", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: "Open dialog" }).click();
    const dialog = page.getByRole("dialog", { name: "Suspend this membership?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription(
      "The member loses gate access immediately. Payments already taken are not refunded.",
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("toasts announce success and failure through the notification region", async ({ page }) => {
    await page.goto("/ui-gallery", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: "Success toast" }).click();
    await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
    await expect(page.getByText("The plan is live.")).toBeVisible();

    await page.getByRole("button", { name: "Error toast" }).click();
    const notices = page.getByRole("region", { name: "Notifications" });
    await expect(notices.getByRole("alert")).toContainText("Check the highlighted fields.");
  });

  test("sortable headers expose aria-sort and reorder the rows", async ({ page }) => {
    await page.goto("/ui-gallery", { waitUntil: "networkidle" });
    // Scoped to the region rather than to ".people-table", which the brand sheet's numeral
    // sample now also renders.
    const table = page.getByRole("region", { name: "Sample members" });
    const header = table.getByRole("columnheader", { name: /Joined/ });
    const dates = table.locator("tbody tr td:nth-child(2)");

    // An unsorted column says so instead of claiming an order the rows do not have, and the
    // scroll shell stays a keyboard-reachable region.
    await expect(header).toHaveAttribute("aria-sort", "none");
    await expect(table).toHaveAttribute("tabindex", "0");
    const unsorted = await dates.allTextContents();

    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    const ascending = await dates.allTextContents();
    expect(ascending).toEqual([...ascending].sort());
    expect(ascending).not.toEqual(unsorted);

    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    expect(await dates.allTextContents()).toEqual([...ascending].reverse());
  });

  for (const width of widths) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      // Five routes, each compiled on demand in dev mode.
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 900 });

      for (const path of ["/ui-gallery", "/", "/join", "/schedule", "/faq"]) {
        await page.goto(path, { waitUntil: "networkidle" });
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          overflow.scrollWidth,
          `${path} overflows horizontally at ${width}px (${overflow.scrollWidth} > ${overflow.clientWidth})`,
        ).toBeLessThanOrEqual(overflow.clientWidth + 1);
      }
    });
  }

  test("axe: gallery at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/ui-gallery", { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const summary = results.violations
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)
      .join("\n");
    expect(results.violations, summary).toEqual([]);
  });
});
