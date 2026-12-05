import {
  expect as baseExpect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const expect = baseExpect.configure({ timeout: 30_000 });

const enabled = process.env.SKELETON_HARNESS_AUTH === "1";

test.skip(
  !enabled,
  "Set SKELETON_HARNESS_AUTH=1 against a dev server using the isolated demo database to exercise persistent workspace shells.",
);

const MEMBER_EMAIL = process.env.DEMO_MEMBER_EMAIL ?? "member.verify.1796394558@example.com";
const TRAINER_EMAIL = process.env.DEMO_TRAINER_EMAIL ?? "trainer.verify.1796394558@example.com";
const OWNER_EMAIL = process.env.DEMO_OWNER_EMAIL ?? "demo.owner@sample.ahmedfitness.example";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Long-secure-Password1!";

const stateDir = path.resolve(".playwright-artifacts/shell-session");
const stateFile = (role: string) => path.join(stateDir, `${role}.json`);

type MarkedWindow = Window & { __spaProbe?: number };

async function signIn(
  browser: Browser,
  email: string,
  landing: RegExp,
  stateName: string,
): Promise<boolean> {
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
      page
        .waitForURL(landing, { timeout: 60_000 })
        .then(() => "landed" as const)
        .catch(() => "timeout" as const),
      page
        .getByText(/sign-in failed/i)
        .first()
        .waitFor({ timeout: 60_000 })
        .then(() => "rejected" as const)
        .catch(() => "timeout" as const),
    ]);
    if (outcome !== "landed") return false;
    await page.waitForLoadState("networkidle");
    await context.storageState({ path: stateFile(stateName) });
    return true;
  } finally {
    await context.close().catch(() => {});
  }
}

async function openWorkspace(browser: Browser, stateName: string, source: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ storageState: stateFile(stateName) });
  const page = await context.newPage();
  await page.goto(source);
  await page.waitForLoadState("networkidle");
  return { context, page };
}

async function markShell(page: Page) {
  await page.evaluate(() => {
    (window as MarkedWindow).__spaProbe = 1;
    const shell = document.querySelector("main");
    const sidebar = document.querySelector("aside");
    if (shell) (shell as HTMLElement & { __persistMark?: string }).__persistMark = "kept";
    if (sidebar) (sidebar as HTMLElement & { __persistMark?: string }).__persistMark = "kept";
  });
}

async function shellState(page: Page) {
  return page.evaluate(() => {
    const shell = document.querySelector("main") as (HTMLElement & { __persistMark?: string }) | null;
    const sidebar = document.querySelector("aside") as (HTMLElement & { __persistMark?: string }) | null;
    return {
      probe: (window as MarkedWindow).__spaProbe === 1,
      shell: shell?.__persistMark === "kept",
      sidebar: sidebar?.__persistMark === "kept",
    };
  });
}

test.describe("persistent member workspace shell", () => {
  test.describe.configure({ mode: "serial", timeout: 180_000 });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    const signedIn = await signIn(browser, MEMBER_EMAIL, /\/account$/, "member");
    test.skip(!signedIn, "Demo member sign-in is unavailable for this environment.");
  });

  test("keeps the shell mounted across sidebar navigation with instant active state", async ({ browser }) => {
    const { context, page } = await openWorkspace(browser, "member", "/account");
    await markShell(page);

    await page.locator('.member-workspace__sidebar a[href="/account/training"]').click();
    await expect(page).toHaveURL(/\/account\/training$/);
    await expect(page.getByRole("heading", { level: 1, name: "My training" })).toBeVisible();
    await expect(page.locator('.member-workspace__sidebar a[href="/account/training"]')).toHaveAttribute("aria-current", "page");
    expect(await shellState(page)).toEqual({ probe: true, shell: true, sidebar: true });
    await context.close();
  });

  test("preserves collapsed sidebar state and shell identity across routes", async ({ browser }) => {
    const { context, page } = await openWorkspace(browser, "member", "/account");
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.locator("main")).toHaveClass(/is-sidebar-collapsed/);
    await markShell(page);

    await page.locator('.member-workspace__sidebar a[href="/membership"]').click();
    await expect(page).toHaveURL(/\/membership$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your membership" })).toBeVisible();
    await expect(page.locator("main")).toHaveClass(/is-sidebar-collapsed/);
    expect(await shellState(page)).toEqual({ probe: true, shell: true, sidebar: true });
    await context.close();
  });

  test("keeps the shell mounted across back and forward navigation", async ({ browser }) => {
    const { context, page } = await openWorkspace(browser, "member", "/account");
    await markShell(page);

    await page.locator('.member-workspace__sidebar a[href="/account/access"]').click();
    await expect(page).toHaveURL(/\/account\/access$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/account$/);
    expect(await shellState(page)).toEqual({ probe: true, shell: true, sidebar: true });
    await page.goForward();
    await expect(page).toHaveURL(/\/account\/access$/);
    expect(await shellState(page)).toEqual({ probe: true, shell: true, sidebar: true });
    await context.close();
  });
});

test.describe("persistent trainer workspace shell", () => {
  test.describe.configure({ mode: "serial", timeout: 180_000 });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    const signedIn = await signIn(browser, TRAINER_EMAIL, /\/trainer$/, "trainer");
    test.skip(!signedIn, "Demo trainer sign-in is unavailable for this environment.");
  });

  test("keeps the shell mounted when switching trainer pages", async ({ browser }) => {
    const { context, page } = await openWorkspace(browser, "trainer", "/trainer");
    await markShell(page);

    await page.locator('.role-workspace__sidebar a[href="/trainer/members"]').click();
    await expect(page).toHaveURL(/\/trainer\/members$/);
    await expect(page.locator('.role-workspace__sidebar a[href="/trainer/members"]')).toHaveAttribute("aria-current", "page");
    expect(await shellState(page)).toEqual({ probe: true, shell: true, sidebar: true });
    await context.close();
  });
});

test.describe("admin workspace shell", () => {
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    const signedIn = await signIn(browser, OWNER_EMAIL, /\/admin$/, "owner");
    test.skip(!signedIn, "Demo Owner sign-in is unavailable for this environment.");
  });

  test("keeps the admin shell mounted and bypasses it for the full-bleed security page", async ({ browser }) => {
    const { context, page } = await openWorkspace(browser, "owner", "/admin");
    await expect(page.locator(".admin-sidebar")).toBeVisible();
    await markShell(page);

    const paymentsLink = page.locator('.admin-sidebar a[href="/admin/payments"]');
    await paymentsLink.click();
    await expect(page).toHaveURL(/\/admin\/payments$/);
    await expect(paymentsLink).toHaveAttribute("aria-current", "page");
    expect(await shellState(page)).toEqual({ probe: true, shell: true, sidebar: true });

    await page.goto("/admin/security");
    await expect(page.locator("main.auth-screen")).toBeVisible();
    await expect(page.locator(".admin-sidebar")).toHaveCount(0);

    await context.close();
  });
});

test.describe("shell access boundaries", () => {
  test("redirects anonymous visitors away from every workspace entry point", async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext();
    for (const route of ["/admin", "/admin/payments", "/account", "/membership", "/trainer", "/reception"]) {
      const page = await context.newPage();
      // Streaming redirects can abort the document load mid-flight; the URL assertion is the contract.
      await page.goto(route, { waitUntil: "domcontentloaded" }).catch(() => {});
      await expect(page, `${route} should land on the login screen`).toHaveURL(/\/login/);
      await page.close();
    }
    await context.close().catch(() => {});
  });

  test("does not wrap the member preview harness in the authenticated shell", async ({ page }) => {
    await page.goto("/preview/member");
    await expect(page).toHaveURL(/\/preview\/member$/);
    await expect(page.getByText("Member loading preview")).toBeVisible();
    await expect(page.locator(".member-workspace")).toHaveCount(0);
  });
});
