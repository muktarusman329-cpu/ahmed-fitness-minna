import { expect, test, type Page } from "@playwright/test";

// Whether any training times are published is CMS state: the live database can be empty while the
// demo harness seeds a full week, so each test asserts the contract for the state it actually finds.
async function schedulePublished(page: Page): Promise<boolean> {
  await expect(page.locator(".schedule-explorer, .empty-state__title").first()).toBeVisible();
  const published = (await page.locator(".schedule-explorer").count()) > 0;
  test.info().annotations.push({
    type: "schedule-state",
    description: published ? "schedule published" : "schedule unpublished",
  });
  return published;
}

test.describe("published schedule", () => {
  test("shows either the explorer or the empty state, never a half-render", async ({ page }) => {
    await page.goto("/schedule");

    if (!(await schedulePublished(page))) {
      await expect(page.getByRole("heading", { name: "Schedule not published" })).toBeVisible();
      await expect(page.getByText("Training times have not been configured.")).toBeVisible();
      await expect(page.locator(".schedule-explorer")).toHaveCount(0);
      return;
    }

    // The full week is the desktop layout. The day tablist mounts only at <=760px, where
    // ScheduleExplorer flips `compact` from a matchMedia listener, so its absence here is asserted
    // rather than assumed: a desktop run that suddenly renders tabs is a layout regression too.
    await expect(page.locator(".schedule-week")).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Training day" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Schedule not published" })).toHaveCount(0);
    const columns = page.locator(".schedule-column");
    expect(await columns.count()).toBeGreaterThan(0);
    // Each session group is a labelled region, so the count text and the day heading both exist.
    await expect(page.locator(".schedule-count")).toBeVisible();
    for (const column of await columns.all()) {
      await expect(column.getByRole("heading", { level: 2 })).toBeVisible();
    }
  });

  test("stays readable on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/schedule");

    if (!(await schedulePublished(page))) {
      await expect(page.getByRole("heading", { name: "Schedule not published" })).toBeVisible();
      await expect(page.getByText("Training times have not been configured.")).toBeVisible();
      return;
    }

    // The week collapses onto the day tablist, and nothing may run past the viewport.
    await expect(page.getByRole("tablist", { name: "Training day" })).toBeVisible();
    await expect(page.locator(".schedule-week")).toHaveCount(0);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
    const explorer = await page.locator(".schedule-explorer").boundingBox();
    expect(explorer).not.toBeNull();
    expect(explorer!.x + explorer!.width).toBeLessThanOrEqual(390);
  });
});
