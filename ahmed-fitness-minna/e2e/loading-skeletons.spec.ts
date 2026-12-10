import { expect, test, type Page } from "@playwright/test";

type PreviewRoute = {
  href: string;
  skeleton: string;
  shell?: "admin" | "member" | "role" | "reception" | "auth";
  redirect?: boolean;
  content?: RegExp;
  sync?: true;
};

const routes: PreviewRoute[] = [
  { href: "/", skeleton: "marketing-home" },
  { href: "/about", skeleton: "marketing-about" },
  { href: "/contact", skeleton: "marketing-contact" },
  { href: "/faq", skeleton: "marketing-faq" },
  { href: "/gallery", skeleton: "marketing-gallery" },
  { href: "/join", skeleton: "marketing-join" },
  { href: "/pricing", skeleton: "marketing-pricing" },
  { href: "/privacy", skeleton: "marketing-privacy", sync: true },
  { href: "/programs", skeleton: "marketing-programs" },
  { href: "/programs/strength-foundations", skeleton: "marketing-program-detail" },
  { href: "/schedule", skeleton: "marketing-schedule" },
  { href: "/terms", skeleton: "marketing-terms", sync: true },
  { href: "/trainers", skeleton: "marketing-trainers" },
  { href: "/trainers/ada-demo", skeleton: "marketing-trainer-detail" },
  { href: "/newsletter/confirm?token=preview", skeleton: "marketing-newsletter-confirm", content: /\/newsletter\/confirm/, sync: true },
  { href: "/newsletter/unsubscribe?token=preview", skeleton: "marketing-newsletter-unsubscribe", content: /\/newsletter\/unsubscribe/, sync: true },
  { href: "/login", skeleton: "auth-login" },
  { href: "/register", skeleton: "auth-register" },
  { href: "/forgot-password", skeleton: "auth-forgot-password" },
  { href: "/reset-password?token=preview", skeleton: "auth-reset-password", sync: true },
  { href: "/verify-email?token=preview", skeleton: "auth-verify-email", sync: true },
  { href: "/admin", skeleton: "admin-dashboard", shell: "admin", redirect: true },
  { href: "/admin/attendance", skeleton: "admin-attendance", shell: "admin", redirect: true },
  { href: "/admin/leads", skeleton: "admin-leads", shell: "admin", redirect: true },
  { href: "/admin/members", skeleton: "admin-members", shell: "admin", redirect: true },
  { href: "/admin/members/000000000000000000000000", skeleton: "admin-member-detail", shell: "admin", redirect: true },
  { href: "/admin/membership-plans", skeleton: "admin-membership-plans", shell: "admin", redirect: true },
  { href: "/admin/payments", skeleton: "admin-payments", shell: "admin", redirect: true },
  { href: "/admin/profile", skeleton: "admin-profile", shell: "admin", redirect: true },
  { href: "/admin/security", skeleton: "admin-security", shell: "auth", redirect: true },
  { href: "/admin/settings", skeleton: "admin-settings", shell: "admin", redirect: true },
  { href: "/admin/settings/branding", skeleton: "admin-settings-section", shell: "admin", redirect: true },
  { href: "/admin/staff", skeleton: "admin-staff", shell: "admin", redirect: true },
  { href: "/admin/subscriptions", skeleton: "admin-subscriptions", shell: "admin", redirect: true },
  { href: "/admin/trainers", skeleton: "admin-trainers", shell: "admin", redirect: true },
  { href: "/account", skeleton: "member-overview", shell: "member", redirect: true },
  { href: "/account/access", skeleton: "member-access", shell: "member", redirect: true },
  { href: "/account/profile", skeleton: "member-profile", shell: "member", redirect: true },
  { href: "/account/security", skeleton: "member-security", shell: "member", redirect: true },
  { href: "/account/training", skeleton: "member-training", shell: "member", redirect: true },
  { href: "/membership", skeleton: "member-membership", shell: "member", redirect: true },
  { href: "/membership/return?reference=preview", skeleton: "member-payment-return", shell: "member", redirect: true },
  { href: "/trainer", skeleton: "trainer-dashboard", shell: "role", redirect: true },
  { href: "/trainer/members", skeleton: "trainer-members", shell: "role", redirect: true },
  { href: "/trainer/members/000000000000000000000000", skeleton: "trainer-member-detail", shell: "role", redirect: true },
  { href: "/trainer/profile", skeleton: "trainer-profile", shell: "role", redirect: true },
  { href: "/trainer/training/plans", skeleton: "trainer-plans", shell: "role", redirect: true },
  { href: "/trainer/training/progress", skeleton: "trainer-progress", shell: "role", redirect: true },
  { href: "/trainer/training/schedule", skeleton: "trainer-schedule", shell: "role", redirect: true },
  { href: "/reception", skeleton: "reception-checkin", shell: "reception", redirect: true },
  { href: "/reception/profile", skeleton: "reception-profile", shell: "reception", redirect: true },
  { href: "/dashboard", skeleton: "app-fallback", redirect: true },
];

const enabled = process.env.SKELETON_HARNESS === "1";

function requiresSession(href: string) {
  return /^\/(admin|account|membership|trainer|reception)/.test(href);
}


function previewSource(href: string) {
  if (href === "/dashboard") return "/skeleton-preview";
  if (href.startsWith("/admin")) return "/preview/admin";
  if (href.startsWith("/account") || href.startsWith("/membership")) return "/preview/member";
  if (href.startsWith("/trainer")) return "/preview/trainer";
  if (href.startsWith("/reception")) return "/preview/reception";
  if (/^\/(login|register|forgot-password|reset-password|verify-email)/.test(href)) return "/preview/auth";
  return "/preview/marketing";
}

function expectedUrl(route: PreviewRoute) {
  if (route.content) return route.content;
  const path = route.href.split("?")[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${path}(\\?.*)?$`);
}

// The detail routes below are the slugs seeded by scripts/demo-content.ts, so the
// harness expects a development server on the isolated demo database.
test.skip(
  !enabled,
  "Set SKELETON_HARNESS=1 against a demo-database development server (npm run e2e:demo -- e2e/loading-skeletons.spec.ts) to exercise loading boundaries.",
);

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

test.describe("page-specific loading skeletons", () => {
  test.describe.configure({ timeout: 300_000 });

  test.beforeAll(async ({ browser }) => {
    // Raises the hook (and suite) budget for warming ~50 routes on a cold dev
    // server. Individual navigations and waits below stay explicitly bounded,
    // so a stalled route still fails in about a minute rather than the budget.
    test.setTimeout(600_000);
    // The fallback starts streaming only once the server responds; a cold dev
    // compile would consume the observation window, so compile every route first.
    const context = await browser.newContext();
    const page = await context.newPage();
    const sources = new Set(routes.map((route) => previewSource(route.href)));
    for (const source of sources) {
      // domcontentloaded: hydration is awaited explicitly below, and the full
      // load event can stall on media under a busy image optimizer.
      await page
        .goto(source, { waitUntil: "domcontentloaded", timeout: 30_000 })
        .catch(() => undefined);
      await page.waitForLoadState("domcontentloaded").catch(() => undefined);
    }
    for (const route of routes) {
      if (requiresSession(route.href)) continue;
      await page
        .goto(route.href, { waitUntil: "domcontentloaded", timeout: 30_000 })
        .catch(() => undefined);
      await page.waitForLoadState("domcontentloaded").catch(() => undefined);
    }
    await context.close();
  });

  test.beforeEach(async ({ page }) => {
    await page.route("**/*", async (route) => {
      // Prefetch would resolve the route before the click and hide the fallback.
      if (route.request().headers()["next-router-prefetch"] === "1") {
        await route.abort();
        return;
      }
      await route.continue();
    });
  });

  for (const route of routes) {
    test(
      route.sync
        ? `${route.href} resolves without a visible loading window`
        : `${route.href} renders the ${route.skeleton} skeleton`,
      async ({ page }) => {
      test.skip(
        requiresSession(route.href),
        "Protected routes redirect before the page suspends. Member and trainer transitions are covered authenticated in loading-skeletons-auth.spec.ts; admin and reception await Owner/reception credentials.",
      );
      await page.goto(previewSource(route.href), { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForFunction(
        () => document.documentElement.dataset.previewHydrated === "true",
        undefined,
        { timeout: 30_000 },
      );
      const throttling = await throttleStreaming(page);
      await page.locator(`[data-preview-route="${route.href}"]`).click({ noWaitAfter: true });

      if (route.sync) {
        // These routes settle inside the server's first render flush (the local demo
        // database answers in ~1ms), so React never paints the leaf fallback even
        // though the boundary is compiled and shipped - loading-routes.test.ts
        // asserts it structurally. Verify the navigation still lands on real content
        // without a blank frame or a hung skeleton.
        await expect(page.locator("h1")).toBeVisible({ timeout: 20_000 });
        await expect(page.locator("[data-skeleton]")).toHaveCount(0, { timeout: 20_000 });
        await stopThrottling(throttling);
        await expect(page).toHaveURL(expectedUrl(route), { timeout: 30_000 });
        return;
      }

      const skeleton = page.locator(`[data-skeleton="${route.skeleton}"]`);
      await expect(skeleton).toBeVisible({ timeout: 20_000 });

      const isAuth =
        route.href.startsWith("/login") ||
        route.href.startsWith("/register") ||
        route.href.startsWith("/forgot-password") ||
        route.href.startsWith("/reset-password") ||
        route.href.startsWith("/verify-email");
      const chrome =
        route.shell === "admin" ? ".admin-sidebar"
        : route.shell === "member" ? ".member-workspace__sidebar"
        : route.shell === "role" ? ".role-workspace__sidebar"
        : route.shell === "reception" ? ".reception-shell__topbar"
        : isAuth ? ".auth-screen"
        : route.skeleton === "app-fallback" ? null
        : ".site-header";

      const cues = await page.evaluate(
        ({ name, shell, chromeSelector }) => {
          const region = document.querySelector(`[data-skeleton="${name}"]`);
          const block = region?.querySelector<HTMLElement>(".sk-block");
          return {
            region: Boolean(region),
            shell: shell ? Boolean(document.querySelector(`[data-shell="${shell}"]`)) : null,
            chrome: chromeSelector ? Boolean(document.querySelector(chromeSelector)) : null,
            animation: block ? getComputedStyle(block).animationName : null,
          };
        },
        { name: route.skeleton, shell: route.shell ?? null, chromeSelector: chrome },
      );
      expect(cues).toEqual({
        region: true,
        shell: route.shell ? true : null,
        chrome: chrome ? true : null,
        animation: "none",
      });

      await stopThrottling(throttling);
      await expect(page.locator("[data-skeleton]")).toHaveCount(0, { timeout: 30_000 });

      if (route.redirect) {
        await expect(page).toHaveURL(/\/login$/, { timeout: 30_000 });
      } else {
        await expect(page).toHaveURL(expectedUrl(route));
      }
      await expect(page.locator("main")).toBeVisible();
    });
  }

  test("keeps the loading skeleton within the viewport on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/preview/marketing", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForFunction(
      () => document.documentElement.dataset.previewHydrated === "true",
      undefined,
      { timeout: 30_000 },
    );
    const throttling = await throttleStreaming(page);
    await page.locator('[data-preview-route="/pricing"]').click({ noWaitAfter: true });

    const skeleton = page.locator('[data-skeleton="marketing-pricing"]');
    await expect(skeleton).toBeVisible({ timeout: 20_000 });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    await stopThrottling(throttling);
    await expect(page.locator("[data-skeleton]")).toHaveCount(0, { timeout: 30_000 });
  });
});
