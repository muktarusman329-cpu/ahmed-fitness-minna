import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const enabled = process.env.SKELETON_HARNESS_AUTH === "1";

test.skip(
  !enabled,
  "Set SKELETON_HARNESS_AUTH=1 against a dev server using the isolated demo database to exercise authenticated loading boundaries.",
);

const MEMBER_EMAIL = process.env.DEMO_MEMBER_EMAIL ?? "member.verify.1796394558@example.com";
const TRAINER_EMAIL = process.env.DEMO_TRAINER_EMAIL ?? "trainer.verify.1796394558@example.com";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "Long-secure-Password1!";

// Kept outside Playwright's output directory: a concurrent run cleaning
// .playwright-artifacts would otherwise delete these mid-suite.
const stateDir = path.resolve(".pw-session/skeleton");
const stateFile = (role: "member" | "trainer") => path.join(stateDir, `${role}.json`);

async function signIn(browser: Browser, email: string, landing: RegExp, stateName: "member" | "trainer") {
  mkdirSync(stateDir, { recursive: true });
  const context = await browser.newContext();
  await context.route("**/*", async (route) => {
    if (route.request().headers()["next-router-prefetch"] === "1") {
      await route.abort();
      return;
    }
    await route.continue();
  });
  const page = await context.newPage();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(landing, { timeout: 45_000 });
  await context.storageState({ path: stateFile(stateName) });
  await context.close();
}

async function throttleStreaming(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 600,
    downloadThroughput: 60 * 1024,
    uploadThroughput: 60 * 1024,
    connectionType: "cellular3g",
  });
  return session;
}

async function stopThrottling(session: Awaited<ReturnType<typeof throttleStreaming>>) {
  await session.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
    connectionType: "none",
  });
  await session.detach();
}

type Transition = {
  source: string;
  href: string;
  skeleton: string;
  shell: "member" | "role";
};

const memberRoutes: Transition[] = [
  { source: "/membership", href: "/account", skeleton: "member-overview", shell: "member" },
  { source: "/account", href: "/account/training", skeleton: "member-training", shell: "member" },
  { source: "/account", href: "/account/access", skeleton: "member-access", shell: "member" },
  { source: "/account", href: "/account/profile", skeleton: "member-profile", shell: "member" },
  { source: "/account", href: "/account/security", skeleton: "member-security", shell: "member" },
  { source: "/account", href: "/membership", skeleton: "member-membership", shell: "member" },
];

const trainerRoutes: Transition[] = [
  { source: "/trainer", href: "/trainer/members", skeleton: "trainer-members", shell: "role" },
  { source: "/trainer", href: "/trainer/training/plans", skeleton: "trainer-plans", shell: "role" },
  { source: "/trainer", href: "/trainer/training/schedule", skeleton: "trainer-schedule", shell: "role" },
  { source: "/trainer", href: "/trainer/training/progress", skeleton: "trainer-progress", shell: "role" },
  { source: "/trainer", href: "/trainer/profile", skeleton: "trainer-profile", shell: "role" },
];

async function openWorkspace(browser: Browser, stateName: "member" | "trainer", source: string) {
  const context: BrowserContext = await browser.newContext({ storageState: stateFile(stateName) });
  await context.route("**/*", async (route) => {
    if (route.request().headers()["next-router-prefetch"] === "1") {
      await route.abort();
      return;
    }
    await route.continue();
  });
  const page = await context.newPage();
  await page.goto(source);
  await page.waitForLoadState("networkidle");
  return { context, page };
}

async function warmRoutes(browser: Browser, stateName: "member" | "trainer", hrefs: string[]) {
  const context = await browser.newContext({ storageState: stateFile(stateName) });
  const page = await context.newPage();
  for (const href of hrefs) {
    // A cold dev compile can take longer than the skeleton window; warm it first
    // so each transition exercises the loading boundary rather than compilation.
    await page.goto(href);
    await expect(page.locator("main")).toBeVisible({ timeout: 60_000 });
  }
  await context.close();
}

async function expectTransition(
  browser: Browser,
  stateName: "member" | "trainer",
  transition: Transition,
) {
  await warmRoutes(browser, stateName, [transition.href]);
  const { context, page } = await openWorkspace(browser, stateName, transition.source);
  const prefix = transition.shell === "member" ? "member" : "role";
  const link = page.locator(`.${prefix}-workspace__sidebar a[href="${transition.href}"]`);
  await expect(link).toBeVisible();
  await page.evaluate(() => {
    const shell = document.querySelector("main");
    if (shell) (shell as HTMLElement & { __persistMark?: string }).__persistMark = "kept";
  });

  const throttling = await throttleStreaming(page);
  await link.click({ noWaitAfter: true });

  const skeleton = page.locator(`[data-skeleton="${transition.skeleton}"]`);
  await expect(skeleton).toBeVisible({ timeout: 20_000 });

  const cues = await page.evaluate(
    ({ name, prefix }) => {
      const region = document.querySelector(`[data-skeleton="${name}"]`);
      const block = region?.querySelector<HTMLElement>(".sk-block");
      return {
        region: Boolean(region),
        duplicatedShell: Boolean(document.querySelector("[data-shell]")),
        sidebar: Boolean(document.querySelector(`.${prefix}-workspace__sidebar`)),
        shellPersisted:
          (document.querySelector("main") as (HTMLElement & { __persistMark?: string }) | null)
            ?.__persistMark === "kept",
        animation: block ? getComputedStyle(block).animationName : null,
      };
    },
    { name: transition.skeleton, prefix },
  );
  expect(cues).toEqual({
    region: true,
    duplicatedShell: false,
    sidebar: true,
    shellPersisted: true,
    animation: "none",
  });

  await stopThrottling(throttling);
  await expect(page.locator("[data-skeleton]")).toHaveCount(0, { timeout: 30_000 });
  await expect(page).toHaveURL(new RegExp(`${transition.href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  await expect(page.locator("main")).toBeVisible();
  await context.close();
}

test.describe("authenticated page-specific loading skeletons", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    await signIn(browser, MEMBER_EMAIL, /\/account$/, "member");
    await signIn(browser, TRAINER_EMAIL, /\/trainer$/, "trainer");
  });

  for (const transition of memberRoutes) {
    test(`member ${transition.href} shows ${transition.skeleton}`, async ({ browser }) => {
      await expectTransition(browser, "member", transition);
    });
  }

  for (const transition of trainerRoutes) {
    test(`trainer ${transition.href} shows ${transition.skeleton}`, async ({ browser }) => {
      await expectTransition(browser, "trainer", transition);
    });
  }
});
