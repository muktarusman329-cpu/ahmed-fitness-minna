import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const expect = baseExpect.configure({ timeout: 30_000 });

const enabled = process.env.SKELETON_HARNESS_AUTH === "1";

test.skip(
  !enabled,
  "Set SKELETON_HARNESS_AUTH=1 against a dev server using the isolated demo database to exercise the receptionist desk.",
);

const OWNER_EMAIL = process.env.DEMO_OWNER_EMAIL ?? "demo.owner@sample.ahmedfitness.example";
const RECEPTION_EMAIL = process.env.DEMO_RECEPTION_EMAIL ?? "demo.reception@sample.ahmedfitness.example";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Long-secure-Password1!";
const MEMBER_NUMBER = process.env.DEMO_MEMBER_NUMBER ?? "AF-000005";

const stateDir = path.resolve(".playwright-artifacts/reception-session");
const stateFile = (role: string) => path.join(stateDir, `${role}.json`);

async function signIn(browser: Browser, email: string, landing: RegExp, role: string): Promise<string> {
  mkdirSync(stateDir, { recursive: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await page.locator("#login-email").fill(email);
    await page.locator("#login-password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(landing, { timeout: 60_000 });
    await page.waitForLoadState("networkidle");
    await context.storageState({ path: stateFile(role) });
    return stateFile(role);
  } finally {
    await context.close().catch(() => {});
  }
}

async function openAs(browser: Browser, state: string, viewport: { width: number; height: number }): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: state, viewport });
  const page = await context.newPage();
  return { context, page };
}

/**
 * Opens the desk and waits on the desk's own markers. The page keeps refetching
 * its directory, so `networkidle` is not a signal that it is ready.
 */
async function openDesk(page: Page): Promise<void> {
  await page.goto("/reception", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#reception-title")).toBeVisible();
  await expect(page.locator("section.reception-activity")).toBeVisible();
}

/**
 * A server-rendered control answers a click long before React has attached its
 * handler, so the first click on a cold route can be swallowed with no trace.
 * Repeating it until the page shows the effect keeps the desk's behaviour under
 * test rather than the timing of its hydration.
 */
async function clickUntil(
  control: Locator,
  settled: () => Promise<boolean>,
  description: string,
): Promise<void> {
  await expect
    .poll(
      async () => {
        if (await settled()) return true;
        await control.click({ timeout: 5_000 }).catch(() => undefined);
        return settled();
      },
      { message: description, timeout: 45_000, intervals: [300, 700, 1_500, 3_000] },
    )
    .toBe(true);
}

/** Types a member number into the manual fallback and returns the desk's verdict. */
async function checkInManually(page: Page, memberNumber: string): Promise<string> {
  // Every step carries its own deadline, so a desk that stops responding is
  // reported at the control that failed rather than as a spent test timeout.
  const action = { timeout: 20_000 } as const;
  const panel = page.getByRole("tabpanel", { name: /manual lookup/i });
  await clickUntil(
    page.getByRole("tab", { name: /manual lookup/i }),
    () => panel.isVisible().catch(() => false),
    "the manual fallback did not open",
  );
  const verdict = page.locator(".reception-feedback");
  const stale = page.getByRole("button", { name: "Dismiss message" });
  if (await stale.isVisible().catch(() => false)) {
    await stale.click(action);
    await expect(verdict).toHaveCount(0);
  }
  await panel.locator("input").fill(memberNumber);
  await panel.getByRole("button", { name: /verify and check in/i }).click(action);
  await verdict.waitFor({ state: "visible", timeout: 45_000 });
  return (await verdict.locator("p").innerText()).trim();
}

function attendanceRows(page: Page, memberNumber: string) {
  return page.locator(".reception-activity__list li").filter({ hasText: memberNumber });
}

let ownerState: string | null = null;
let receptionState: string | null = null;

test.beforeAll(async ({ browser }) => {
  receptionState = await signIn(browser, RECEPTION_EMAIL, /\/reception/, "reception");
  ownerState = await signIn(browser, OWNER_EMAIL, /\/(admin|dashboard)/, "owner");
});

test("the desk is the only thing a receptionist is taken to", async ({ browser }) => {
  const { context, page } = await openAs(browser, receptionState!, { width: 1440, height: 900 });
  try {
    await page.goto("/reception");
    await expect(page).toHaveURL(/\/reception$/);
    await expect(page.locator("#reception-title")).toHaveText("Member check-in");
    await expect(page.getByRole("heading", { name: "Scan a member’s pass" })).toBeVisible();
    await expect(page.getByText("Position the member’s QR code inside the scanning frame.")).toHaveCount(0);

    // The desk is a single job: no owner, admin, member-record or payment exits.
    for (const href of ["/admin", "/admin/staff", "/admin/members", "/admin/subscriptions", "/dashboard"]) {
      await expect(page.locator(`a[href="${href}"]`), href).toHaveCount(0);
    }
  } finally {
    await context.close();
  }
});

test("the scanner stays the priority at every width", async ({ browser }) => {
  test.setTimeout(180_000);
  for (const viewport of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "tablet", width: 834, height: 1112 },
    { name: "phone", width: 390, height: 844 },
  ]) {
    const { context, page } = await openAs(browser, receptionState!, viewport);
    try {
      await openDesk(page);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, viewport.name).toBeLessThanOrEqual(0);

      // The camera frame leads the desk and is the biggest block on the screen.
      const scanner = await page.locator(".reception-camera").boundingBox();
      const checkIn = await page.locator(".reception-checkin--desk").boundingBox();
      const activity = await page.locator("section.reception-activity").boundingBox();
      expect(scanner, viewport.name).not.toBeNull();
      expect(checkIn, viewport.name).not.toBeNull();
      expect(activity, viewport.name).not.toBeNull();
      expect(scanner!.height, viewport.name).toBeGreaterThanOrEqual(220);
      // The scanner is reachable without scrolling: the desk never hides the job.
      expect(scanner!.y + scanner!.height, viewport.name).toBeLessThan(viewport.height);
      if (viewport.width > 900) {
        // Two columns: check-in owns the wider one and reads first.
        expect(checkIn!.x, viewport.name).toBeLessThan(activity!.x);
        expect(checkIn!.width, viewport.name).toBeGreaterThan(activity!.width * 1.3);
        expect(scanner!.width, viewport.name).toBeGreaterThan(activity!.width);
        expect(scanner!.width, viewport.name).toBeGreaterThan(checkIn!.width * 0.6);
      } else {
        // Stacked: the scanner comes before the day's list and fills the screen.
        expect(checkIn!.y, viewport.name).toBeLessThan(activity!.y);
        expect(scanner!.width, viewport.name).toBeGreaterThanOrEqual(viewport.width * 0.7);
      }

      // The instruction that tells the desk what to do is never more than a glance away.
      await expect(page.getByRole("button", { name: /start scanner/i })).toBeVisible();
      await expect(page.locator(".reception-live-badge")).toBeVisible();

      await page.screenshot({ path: path.resolve(".playwright-artifacts", `reception-desk-${viewport.name}.png`), fullPage: true });
    } finally {
      await context.close();
    }
  }
});

test("one member number yields one attendance record", async ({ browser }) => {
  test.setTimeout(300_000);
  const { context, page } = await openAs(browser, receptionState!, { width: 1440, height: 900 });
  try {
    await openDesk(page);

    const first = await checkInManually(page, MEMBER_NUMBER);
    expect(first, `unexpected verdict: ${first}`).toMatch(
      /checked in successfully\.|is already checked in for today\.$/,
    );
    expect(first).not.toMatch(/\b(400|401|403|404|429|500|503)\b|api|http|json|token|Mongo|undefined/i);
    // A record the server confirmed is the only thing allowed to read as success.
    expect(await page.locator(".reception-feedback").getAttribute("class")).toMatch(/is-(success|warning)/);

    const second = await checkInManually(page, MEMBER_NUMBER);
    expect(second).toMatch(/already checked in for today\./);
    expect(await page.locator(".reception-feedback").getAttribute("class")).toContain("is-warning");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("section.reception-activity")).toBeVisible();
    await expect(attendanceRows(page, MEMBER_NUMBER)).toHaveCount(1);
  } finally {
    await context.close();
  }
});

test("the attendance feed carries no member-private fields", async ({ browser }) => {
  const { context, page } = await openAs(browser, receptionState!, { width: 1440, height: 900 });
  try {
    // The desk fetches its feed as part of first paint, so the listener has to
    // exist before navigation: on a warm route the response is already gone.
    const response = page.waitForResponse(
      (candidate) => candidate.url().includes("/api/attendance") && candidate.ok(),
      { timeout: 60_000 },
    );
    await page.goto("/reception", { waitUntil: "domcontentloaded" });
    const body = (await (await response).json()) as { records?: Record<string, unknown>[] };
    expect(Array.isArray(body.records)).toBe(true);
    const allowed = new Set([
      "id",
      "memberName",
      "memberNumber",
      "planName",
      "checkInDate",
      "checkedInAt",
      "checkedInBy",
      "source",
    ]);
    for (const record of body.records ?? []) {
      const leaked = Object.keys(record).filter((key) => !allowed.has(key));
      expect(leaked, `record fields: ${leaked.join(", ")}`).toEqual([]);
    }
  } finally {
    await context.close();
  }
});

test("a number the records do not know is answered in words, not with a record", async ({ browser }) => {
  const { context, page } = await openAs(browser, receptionState!, { width: 1440, height: 900 });
  try {
    await openDesk(page);
    const verdict = await checkInManually(page, "AF-999998");
    expect(verdict).toMatch(/no (member profile|valid membership) was found for this pass\./i);
    expect(await page.locator(".reception-feedback").getAttribute("class")).toContain("is-error");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("section.reception-activity")).toBeVisible();
    await expect(attendanceRows(page, "AF-999998")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("a blocked camera is explained without leaking the browser's own words", async ({ browser }) => {
  const { context, page } = await openAs(browser, receptionState!, { width: 1440, height: 900 });
  try {
    await openDesk(page);
    const badge = page.locator(".reception-live-badge");
    await clickUntil(
      page.getByRole("button", { name: /start scanner/i }),
      async () => (await badge.innerText().catch(() => "Camera off")) !== "Camera off",
      "pressing Start never reached the camera",
    );
    await expect(badge).toHaveText("Camera unavailable");
    const feedback = page.locator(".reception-feedback");
    await expect(feedback).toBeVisible();
    const text = await feedback.innerText();
    expect(text).toMatch(/camera/i);
    expect(text).toMatch(/manual member-number lookup/i);
    expect(text).not.toMatch(/NotAllowedError|DOMException|getUserMedia|Permission denied/i);
    // The desk keeps working: the fallback is right there, not behind a reload.
    await expect(page.getByRole("tab", { name: /manual lookup/i })).toBeEnabled();
  } finally {
    await context.close();
  }
});

test("the owner screens are refused by URL and by API", async ({ browser }) => {
  const { context, page } = await openAs(browser, receptionState!, { width: 1440, height: 900 });
  try {
    await page.goto("/admin");
    await expect.poll(() => page.url()).not.toMatch(/\/admin/);
    await page.goto("/admin/staff");
    await expect.poll(() => page.url()).not.toMatch(/\/admin/);

    const staff = await page.request.post("/api/admin/staff", { data: { name: "Probe", email: "probe@example.com", role: "Reception" } });
    expect(staff.status()).toBe(403);
    const body = (await staff.json()) as { message?: string };
    expect(body.message ?? "").not.toMatch(/mongo|token|session|roleAssignments|better-auth/i);

    const settings = await page.request.get("/api/admin/settings");
    expect(settings.status()).toBe(403);
  } finally {
    await context.close();
  }
});

test("a suspended receptionist cannot keep using the session already open on the desk", async ({ browser }) => {
  test.setTimeout(180_000);
  const { context: desk, page } = await openAs(browser, receptionState!, { width: 1440, height: 900 });
  const owner = await openAs(browser, ownerState!, { width: 1440, height: 900 });
  const chip = owner.page.locator(".people-staff-card").filter({ hasText: RECEPTION_EMAIL }).locator(".people-status").first();
  try {
    await openDesk(page);
    await expect(page.locator("#reception-title")).toBeVisible();

    await owner.page.goto("/admin/staff");
    await owner.page.waitForLoadState("networkidle");
    const card = owner.page.locator(".people-staff-card").filter({ hasText: RECEPTION_EMAIL });
    const before = (await chip.innerText()).trim();
    expect(before).not.toMatch(/suspended/i);

    await card.getByRole("button", { name: /suspend account/i }).click();
    await expect(card.getByRole("button", { name: /confirm suspend/i })).toBeVisible();
    await card.getByRole("button", { name: /confirm suspend/i }).click();
    await expect(chip).toContainText(/Suspended/i, { timeout: 45_000 });

    // The desk tab was never signed out by hand; the server has to refuse it.
    const verdict = await checkInManually(page, MEMBER_NUMBER);
    expect(verdict).toMatch(/can no longer record attendance|session has ended|sign in again/i);
    expect(verdict).not.toMatch(/\b(401|403)\b|api|http|token|permission/i);

    const attempt = await page.request.post("/api/reception/attendance/manual", {
      data: { memberNumber: MEMBER_NUMBER },
    });
    expect([401, 403]).toContain(attempt.status());
  } finally {
    await desk.close().catch(() => {});
    // Leave the demo reception account usable for the rest of the suite.
    try {
      await owner.page.goto("/admin/staff");
      await owner.page.waitForLoadState("networkidle");
      const card = owner.page.locator(".people-staff-card").filter({ hasText: RECEPTION_EMAIL });
      await card.getByRole("button", { name: /reactivate account/i }).first().click({ timeout: 45_000 });
      await expect(chip).not.toContainText(/Suspended/i, { timeout: 45_000 });
    } finally {
      await owner.context.close().catch(() => {});
    }
  }
});
