import {
  expect as baseExpect,
  test,
  type Browser,
  type Page,
} from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";

const expect = baseExpect.configure({ timeout: 20_000 });

// Authenticated workspace notifications can only be proven against the isolated
// demo database, so they stay behind the same harness the shell specs use.
const authEnabled = process.env.SKELETON_HARNESS_AUTH === "1";
const MEMBER_EMAIL = process.env.DEMO_MEMBER_EMAIL ?? "member.verify.1796394558@example.com";
const RECEPTION_EMAIL = process.env.DEMO_RECEPTION_EMAIL ?? "demo.reception@sample.ahmedfitness.example";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Long-secure-Password1!";
const stateDir = path.resolve(".pw-session/toast");
const stateFile = (role: string) => path.join(stateDir, `${role}.json`);

const NEWSLETTER_TOKEN = "a".repeat(64);

async function openNewsletter(page: Page) {
  await page.goto("/");
  const form = page.locator(".newsletter-form").first();
  await expect(form).toBeVisible();
  await form.getByRole("textbox", { name: "Email address" }).fill("toast-check@example.test");
  await form.getByRole("checkbox").check();
  return form;
}

async function signIn(browser: Browser, email: string, landing: RegExp, stateName: string): Promise<boolean> {
  mkdirSync(stateDir, { recursive: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await page.locator("#login-email").fill(email);
    await page.locator("#login-password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    const outcome = await Promise.race([
      page.waitForURL(landing, { timeout: 60_000 }).then(() => "landed" as const).catch(() => "timeout" as const),
      page.getByText(/sign-in failed/i).first().waitFor({ timeout: 60_000 }).then(() => "rejected" as const).catch(() => "timeout" as const),
    ]);
    if (outcome !== "landed") return false;
    await page.waitForLoadState("networkidle");
    await context.storageState({ path: stateFile(stateName) });
    return true;
  } finally {
    await context.close().catch(() => {});
  }
}

test.describe("platform toast notifications", () => {
  test("announces a successful newsletter action, survives navigation, and dismisses by keyboard", async ({ page }) => {
    await page.route("**/api/newsletter", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, message: "Check your inbox to confirm your subscription." }) });
    });
    // Warm the target route first: a cold dev compile can outlive the success
    // duration, which would prove nothing about toast survival across navigation.
    await page.goto("/programs");
    const form = await openNewsletter(page);
    await form.getByRole("button", { name: "Subscribe" }).click();
    const notification = page.locator(".toast").filter({ hasText: "Subscription request received" });
    await expect(notification).toBeVisible();

    await page.getByRole("link", { name: "Programs", exact: true }).first().click();
    await expect(page).toHaveURL(/\/programs$/);
    await expect(notification).toBeVisible();

    const dismiss = notification.getByRole("button", { name: "Dismiss notification" });
    await dismiss.focus();
    await page.keyboard.press("Enter");
    await expect(notification).toHaveCount(0);
  });

  test("shows one accessible error when an async action fails", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/newsletter", async (route) => {
      requests += 1;
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, message: "We could not save that subscription." }) });
    });
    const form = await openNewsletter(page);
    const submit = form.getByRole("button", { name: "Subscribe" });
    await submit.click();
    const notification = page.locator(".toast").filter({ hasText: "Subscription could not be saved" });
    await expect(notification).toBeVisible();
    expect(requests).toBe(1);
    await expect(page.locator(".toast")).toHaveCount(1);
    await expect(notification).toContainText("We could not save that subscription.");
  });

  test("keeps the notification in the mobile safe area and respects reduced motion", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/api/newsletter", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    });
    const form = await openNewsletter(page);
    await form.getByRole("button", { name: "Subscribe" }).click();
    const notification = page.locator(".toast").filter({ hasText: "Subscription request received" });
    await expect(notification).toBeVisible();
    const box = await notification.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    // The scanner-free layout must stay clear of the mobile control area too.
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    const animation = await notification.evaluate((element) => getComputedStyle(element).animationName);
    expect(animation).toBe("none");
  });

  test("registers a single notification region for public and workspace routes", async ({ page }) => {
    for (const route of ["/", "/pricing", "/login"]) {
      await page.goto(route);
      await expect(page.locator(".toast-region")).toHaveCount(1);
      const semantics = await page.locator(".toast-region").first().evaluate((element) => ({
        role: element.getAttribute("role"),
        label: element.getAttribute("aria-label"),
        live: element.getAttribute("aria-live"),
        atomic: element.getAttribute("aria-atomic"),
      }));
      expect(semantics).toEqual({ role: "region", label: "Notifications", live: "polite", atomic: "false" });
    }

    await page.goto("/");
    await page.getByRole("link", { name: "Pricing", exact: true }).first().click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(page.locator(".toast-region")).toHaveCount(1);
  });

  test("announces a sign-in failure without repeating the typed credentials", async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", (route) =>
      route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Invalid credentials" }) }),
    );
    await page.goto("/login");
    await page.getByLabel("Email address").fill("toast-probe@example.test");
    await page.getByLabel("Password", { exact: true }).fill("wrong-password-here");
    await page.getByRole("button", { name: "Sign in" }).click();

    const notification = page.locator(".toast--error").filter({ hasText: "Sign in failed" });
    await expect(notification).toBeVisible();
    await expect(notification).toHaveAttribute("role", "alert");
    await expect(notification).not.toContainText("toast-probe@example.test");
    await expect(notification).not.toContainText("wrong-password-here");

    // A second immediate failure must not stack an identical notification.
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(notification).toBeVisible();
    await expect(page.locator(".toast")).toHaveCount(1);
  });

  test("announces a rejected registration without authenticating the visitor", async ({ page }) => {
    await page.route("**/api/auth/sign-up/email", (route) =>
      route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ message: "Sign up is not allowed" }) }),
    );
    // Settled before typing: the fields are controlled state, so a pre-hydration fill is wiped.
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#register-email", { state: "visible", timeout: 20_000 });
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Full name").fill("Toast Okafor");
    await page.getByLabel("Email address").fill("toast.register@example.test");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("Password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByLabel("Confirm password", { exact: true }).fill("Long-secure-Password1!");
    await page.getByRole("button", { name: "Create member account" }).click();

    const notification = page.locator(".toast--error").filter({ hasText: "Registration could not start" });
    await expect(notification).toBeVisible();
    await expect(notification).not.toContainText("Long-secure-Password1!");
    await expect(notification).not.toContainText("Sign up is not allowed");
    await expect(page).toHaveURL(/\/register$/);
  });

  test("announces a password reset request as neutral information", async ({ page }) => {
    await page.route("**/api/auth/request-password-reset", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) }),
    );
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill("toast.reset@example.test");
    await page.getByRole("button", { name: "Send reset link" }).click();

    const notification = page.locator(".toast--info").filter({ hasText: "Reset request received" });
    await expect(notification).toBeVisible();
    await expect(notification).toHaveAttribute("role", "status");
  });

  test("stacks distinct failures and dismisses them independently", async ({ page }) => {
    const messages = ["First upstream failure.", "Second upstream failure."];
    let submissions = 0;
    await page.route("**/api/newsletter", (route) => {
      const message = messages[Math.min(submissions, messages.length - 1)];
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, message }) });
    });
    const form = await openNewsletter(page);
    const submit = form.getByRole("button", { name: "Subscribe" });
    await submit.click();
    await expect(page.locator(".toast--error").filter({ hasText: "First upstream failure." })).toBeVisible();
    submissions += 1;
    await submit.click();
    await expect(page.locator(".toast--error").filter({ hasText: "Second upstream failure." })).toBeVisible();
    await expect(page.locator(".toast")).toHaveCount(2);

    await page.locator(".toast").filter({ hasText: "First upstream failure." }).getByRole("button", { name: "Dismiss notification" }).click();
    await expect(page.locator(".toast")).toHaveCount(1);
    await expect(page.locator(".toast").filter({ hasText: "Second upstream failure." })).toBeVisible();
  });

  test("announces a failed contact enquiry and a duplicate as distinct variants", async ({ page }) => {
    const fillEnquiry = async () => {
      await page.goto("/join");
      await page.getByLabel("Full name").fill("Toast Enquirer");
      await page.getByLabel("Phone number").fill("+2348012345678");
      await page.getByLabel(/Email/).first().fill("toast.lead@example.test");
      await page.getByRole("button", { name: "Send request" }).click();
    };

    await page.route("**/api/leads", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, message: "We could not save your request." }) }),
    );
    await fillEnquiry();
    await expect(page.locator(".toast--error").filter({ hasText: "Request could not be sent" })).toBeVisible();

    await page.route("**/api/leads", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, duplicate: true, message: "We already have your request." }) }),
    );
    await fillEnquiry();
    await expect(page.locator(".toast--info").filter({ hasText: "Request already received" })).toBeVisible();
  });

  test("confirms a newsletter subscription from the emailed link", async ({ page }) => {
    await page.route("**/api/newsletter/confirm", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, message: "Your subscription is confirmed." }) }),
    );
    await page.goto(`/newsletter/confirm?token=${NEWSLETTER_TOKEN}`);
    await page.getByRole("button", { name: "Confirm subscription" }).click();
    await expect(page.locator(".toast--success").filter({ hasText: "Subscription confirmed" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Subscription confirmed" })).toBeVisible();
  });

  test("auto-dismisses a transient notification instead of leaving it on screen", async ({ page }) => {
    await page.route("**/api/newsletter", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }),
    );
    const form = await openNewsletter(page);
    await form.getByRole("button", { name: "Subscribe" }).click();
    await expect(page.locator(".toast")).toHaveCount(1);
    await expect(page.locator(".toast")).toHaveCount(0, { timeout: 12_000 });
  });

  test("stays within the accessibility tree while a notification is visible", async ({ page }) => {
    await page.route("**/api/newsletter", (route) =>
      route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, message: "Service unavailable." }) }),
    );
    const form = await openNewsletter(page);
    await form.getByRole("button", { name: "Subscribe" }).click();
    await expect(page.locator(".toast--error")).toHaveCount(1);
    const results = await new AxeBuilder({ page }).include(".toast-region").analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe("authenticated workspace notifications", () => {
  test.describe.configure({ mode: "serial", timeout: 180_000 });

  test("announces payment status only from the server result", async ({ browser }) => {
    test.skip(!authEnabled, "Set SKELETON_HARNESS_AUTH=1 against the isolated demo database.");
    test.setTimeout(180_000);
    const signedIn = await signIn(browser, MEMBER_EMAIL, /\/account$/, "member");
    test.skip(!signedIn, "Demo member sign-in is unavailable for this environment.");

    let providerStatus = "pending";
    const context = await browser.newContext({ storageState: stateFile("member") });
    const page = await context.newPage();
    await page.route("**/api/member/membership/verify", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: providerStatus }) }),
    );
    try {
      await page.goto("/membership/return?reference=TOAST-REF");
      await expect(page.locator(".toast--warning").filter({ hasText: "Payment is still processing" })).toBeVisible();
      await expect(page.locator(".toast--success")).toHaveCount(0);

      providerStatus = "succeeded";
      await page.getByRole("button", { name: "Check payment again" }).click();
      await expect(page.locator(".toast--success").filter({ hasText: "Payment verified" })).toBeVisible();
      await expect(page.locator(".toast--warning")).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("announces a failed profile picture upload", async ({ browser }) => {
    test.skip(!authEnabled, "Set SKELETON_HARNESS_AUTH=1 against the isolated demo database.");
    test.setTimeout(180_000);
    const signedIn = await signIn(browser, MEMBER_EMAIL, /\/account$/, "member");
    test.skip(!signedIn, "Demo member sign-in is unavailable for this environment.");

    const context = await browser.newContext({ storageState: stateFile("member") });
    const page = await context.newPage();
    await page.route("**/api/account/avatar", (route) =>
      route.fulfill({ status: 413, contentType: "application/json", body: JSON.stringify({ ok: false, message: "That image is too large." }) }),
    );
    try {
      await page.goto("/account/profile");
      await page.waitForLoadState("networkidle");
      const input = page.locator('input[type="file"]').first();
      await expect(input).toBeAttached();
      await input.setInputFiles({
        name: "toast.png",
        mimeType: "image/png",
        buffer: Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63600000020001e221bc330000000049454e44ae426082", "hex"),
      });
      await expect(page.locator(".toast--error").filter({ hasText: "Profile picture could not be uploaded" })).toBeVisible();
      await expect(page.locator(".toast--success").filter({ hasText: "Profile picture updated" })).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("announces a reception check-in without blocking the next scan", async ({ browser }) => {
    test.skip(!authEnabled, "Set SKELETON_HARNESS_AUTH=1 against the isolated demo database.");
    test.setTimeout(180_000);
    const signedIn = await signIn(browser, RECEPTION_EMAIL, /\/reception$/, "reception");
    test.skip(!signedIn, "Demo reception sign-in is unavailable for this environment.");

    const context = await browser.newContext({ storageState: stateFile("reception") });
    const page = await context.newPage();
    const directory = { date: "2026-12-08", page: 1, pageSize: 10, total: 0, records: [] };
    await page.route("**/api/attendance*", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(directory) }),
    );
    const checkIn = {
      status: "checked_in",
      eligible: true,
      member: { fullName: "Toast Member", memberNumber: "AF-000123" },
      planName: "Monthly",
      expiresAt: null,
      attendance: {
        id: "attendance-toast",
        memberName: "Toast Member",
        memberNumber: "AF-000123",
        planName: "Monthly",
        checkInDate: "2026-12-08",
        checkedInAt: "2026-12-08T09:00:00.000Z",
        checkedInBy: "Reception Desk",
        source: "manual",
      },
    };
    let scans = 0;
    await page.route("**/api/reception/attendance/manual", (route) => {
      scans += 1;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(checkIn) });
    });
    try {
      await page.goto("/reception");
      await page.getByRole("tab", { name: /manual lookup/i }).click();
      await page.getByLabel("Member number").fill("AF-000123");
      await page.getByRole("button", { name: "Verify and check in" }).click();

      const notification = page.locator(".toast--success").filter({ hasText: "Checked in" });
      await expect(notification).toBeVisible();
      // The scan card keeps its persistent verdict and the form is ready again.
      await expect(page.locator(".reception-feedback").first()).toContainText("Toast Member checked in successfully.");
      await expect(page.locator("#reception-tab-scan")).toBeVisible();

      await page.getByRole("tab", { name: /scan pass/i }).click();
      await page.getByRole("tab", { name: /manual lookup/i }).click();
      await page.getByLabel("Member number").fill("AF-000123");
      await page.getByRole("button", { name: "Verify and check in" }).click();
      await expect.poll(() => scans).toBe(2);
    } finally {
      await context.close();
    }
  });
});
