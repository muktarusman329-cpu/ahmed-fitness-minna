import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Where the public site sends people. Every case here is about a button working on the
 * first click, so the assertions follow the browser to the destination rather than
 * stopping at the href. The unauthenticated cases need no account; the last one signs in
 * against the isolated demo database and skips itself when that harness is not running.
 *
 * Scoped to `.site-header__auth` rather than the whole bar: the closed mobile menu lives in
 * the same header and carries the same pair, so a bar-wide role query matches both at once.
 */

const REGISTER_WITH_MEMBERSHIP_INTENT =
  /\/register\?next=%2Fmembership(&plan=[0-9a-f]{24})?$/;

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
}

function authPair(page: Page) {
  return page.locator("header.site-header .site-header__auth");
}

/**
 * Contrast of every action label in the open drawer against the surface actually behind it: the
 * button's own fill when it has one, otherwise the panel. The drawer is the dark skin, and the
 * shared secondary button carries ink meant for light surfaces, so an accessibility check on the
 * page alone never sees these — the menu is closed on first paint.
 */
function drawerInk(menu: Locator) {
  return menu.locator(".mobile-menu__actions a").evaluateAll((links) => {
    const parts = (rgb: string) => {
      const [r = 0, g = 0, b = 0, a = 1] = (rgb.match(/[\d.]+/g) ?? []).map(Number);
      return { r, g, b, a };
    };
    const lum = (c: { r: number; g: number; b: number }) => {
      const linear = (value: number) => {
        const srgb = value / 255;
        return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
    };
    return links.map((el) => {
      const cs = getComputedStyle(el);
      const panel = parts(getComputedStyle(el.closest(".mobile-menu") ?? el).backgroundColor);
      const own = parts(cs.backgroundColor);
      const [hi, lo] = [lum(parts(cs.color)), lum(own.a > 0.5 ? own : panel)].sort((a, b) => b - a);
      return {
        text: (el.textContent ?? "").trim().slice(0, 16),
        ratio: Number(((hi + 0.05) / (lo + 0.05)).toFixed(2)),
      };
    });
  });
}

test.describe("public membership journey", () => {
  test("gives a visitor both sign-in actions and each arrives at its own page", async ({ page }) => {
    await page.goto("/");
    await settle(page);

    const bar = authPair(page);
    const logIn = bar.getByRole("link", { name: "Log in", exact: true });
    const signUp = bar.getByRole("link", { name: "Sign up", exact: true });

    await expect(logIn).toHaveAttribute("href", "/login");
    await expect(signUp).toHaveAttribute("href", "/register?next=%2Fmembership");
    // A signed-out visitor is never offered a dashboard they cannot open.
    await expect(bar.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

    await signUp.click();
    await expect(page).toHaveURL(REGISTER_WITH_MEMBERSHIP_INTENT);
    await expect(page.getByLabel("Email address")).toBeVisible();
  });

  test("takes the hero call to action to registration in one click", async ({ page }) => {
    await page.goto("/");
    await settle(page);

    const hero = page.locator(".hero__actions").first();
    await expect(hero.locator("a").first()).toHaveAttribute("href", "/register?next=%2Fmembership");
    await hero.locator("a").first().click();

    await expect(page).toHaveURL(REGISTER_WITH_MEMBERSHIP_INTENT);
  });

  test("reaches registration from a pricing card in one click, plan intact", async ({ page }) => {
    await page.goto("/pricing");
    await settle(page);

    const cards = page.locator(".pricing-plans__card");
    const total = await cards.count();
    test.skip(total === 0, "No published membership plans in this database.");

    const hrefs = new Set<string>();
    for (let index = 0; index < total; index += 1) {
      const href = await cards.nth(index).locator(".pricing-plans__cta").getAttribute("href");
      expect(href, `card ${index} href`).toMatch(
        /^\/register\?next=%2Fmembership&plan=[0-9a-f]{24}$/,
      );
      hrefs.add(href ?? "");
    }
    expect(hrefs.size, "each card carries its own plan").toBe(total);

    // The intermediate /join catalogue used to sit between this button and sign-up, which
    // meant two clicks on visually identical calls to action.
    await expect(page.locator('.pricing-plans__cta[href^="/join?plan="]')).toHaveCount(0);

    const first = cards.first().locator(".pricing-plans__cta");
    const wanted = new URL(`http://localhost${await first.getAttribute("href")}`).searchParams.get("plan");
    await first.click();

    await expect(page).toHaveURL(REGISTER_WITH_MEMBERSHIP_INTENT);
    expect(new URL(page.url()).searchParams.get("plan"), "the chosen plan survives the click").toBe(wanted);
  });

  test("keeps the join page on the same single-click destination", async ({ page }) => {
    await page.goto("/join");
    await settle(page);

    const cta = page.locator(".pricing-plans__cta").first();
    await expect(cta).toHaveAttribute(
      "href",
      /^\/register\?next=%2Fmembership&plan=[0-9a-f]{24}$/,
    );
  });

  test("carries the same actions into the mobile menu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await settle(page);

    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Site menu" });

    await expect(menu.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Sign up", exact: true })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

    // Touch targets stay at the default button size rather than the compact desktop pill.
    const logIn = menu.getByRole("link", { name: "Log in", exact: true });
    expect(await logIn.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);

    // Laid out and sized is not the same as readable; the drawer is the dark skin.
    for (const ink of await drawerInk(menu)) {
      expect(ink.ratio, `drawer action readable: ${ink.text}`).toBeGreaterThanOrEqual(4.5);
    }

    await logIn.click();
    // The route itself is asserted with more room than the default: a development server
    // compiles /login on first sight, and that compile is not part of what this test proves.
    await expect(page).toHaveURL(/\/login$/, { timeout: 45_000 });
    await expect(menu).toBeHidden();
  });

  test("keeps the bar actions reachable at every supported width", async ({ page }) => {
    for (const width of [1440, 1280, 1201, 1200, 1101, 1100, 834, 761, 760, 430, 390, 375, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await settle(page);

      const bar = page.locator("header.site-header");
      const overflow = await bar.evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow, `header overflow at ${width}px`).toBeLessThanOrEqual(0);

      // The primary action is the one the bar never gives up: sign-up for a visitor, the
      // dashboard for a session. It keeps a pointer-sized target and stays inside the bar.
      const signUp = authPair(page).getByRole("link", { name: "Sign up", exact: true });
      await expect(signUp, `sign-up visible at ${width}px`).toBeVisible();
      const box = await signUp.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { height: r.height, right: r.right, width: r.width };
      });
      expect(box.height, `sign-up target height at ${width}px`).toBeGreaterThanOrEqual(24);
      expect(box.width, `sign-up is not squeezed at ${width}px`).toBeGreaterThan(40);
      expect(box.right, `sign-up stays inside the bar at ${width}px`).toBeLessThanOrEqual(width + 1);

      /*
       * `html` and `body` are `overflow-x: clip`, so a bar that outgrows the viewport cannot be
       * scrolled to: whatever crosses the edge is simply unreachable. Measuring the boxes is the
       * only way to see it, and the menu button is the control that used to cross.
       */
      const row = await page.evaluate((at) => {
        const rect = (selector: string) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`Missing ${selector} in the header at ${at}px`);
          const r = el.getBoundingClientRect();
          return { x: r.x, right: r.right, width: r.width, height: r.height };
        };
        const inner = document.querySelector<HTMLElement>(".site-header__inner");
        if (!inner) throw new Error(`Missing .site-header__inner at ${at}px`);
        return {
          bodyScrollWidth: document.body.scrollWidth,
          rowOverflow: inner.scrollWidth - inner.clientWidth,
          logo: rect(".site-header .logo"),
          signUp: rect(".site-header__auth .btn--primary"),
          toggle: rect(".menu-toggle"),
        };
      }, width);

      expect(row.bodyScrollWidth, `document scroll width at ${width}px`).toBeLessThanOrEqual(width);
      expect(row.rowOverflow, `header row overflow at ${width}px`).toBeLessThanOrEqual(0);
      expect(row.logo.right, `logo clears the action at ${width}px`).toBeLessThanOrEqual(
        row.signUp.x - 8,
      );
      expect(row.logo.width, `logo stays legible at ${width}px`).toBeGreaterThanOrEqual(96);

      if (width <= 1200) {
        expect(row.toggle.width, `menu button width at ${width}px`).toBeGreaterThanOrEqual(44);
        expect(row.toggle.height, `menu button height at ${width}px`).toBeGreaterThanOrEqual(44);
        expect(
          row.toggle.right,
          `menu button keeps a gutter at ${width}px (${row.toggle.right} of ${width})`,
        ).toBeLessThanOrEqual(width - 16);
      }

      // Below the phone breakpoint the bar keeps one pill and the menu carries the pair; above
      // it both sit in the bar. Either way a visitor can reach sign-in without scrolling.
      const logIn = authPair(page).getByRole("link", { name: "Log in", exact: true });
      const logInInBar = width > 760;
      if (logInInBar) {
        await expect(logIn, `log-in visible at ${width}px`).toBeVisible();
      } else {
        await expect(logIn, `log-in moves to the menu at ${width}px`).toBeHidden();
        await page.getByRole("button", { name: "Open menu" }).click();
        const menu = page.getByRole("dialog", { name: "Site menu" });
        await expect(menu.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
        await expect(menu.getByRole("link", { name: "Sign up", exact: true })).toBeVisible();
        const menuTarget = await menu
          .getByRole("link", { name: "Log in", exact: true })
          .evaluate((el) => el.getBoundingClientRect().height);
        expect(menuTarget, `menu log-in touch target at ${width}px`).toBeGreaterThanOrEqual(44);
        // The enquiry channel leaves the bar with it, so it has to be reachable somewhere.
        await expect(
          menu.getByRole("link", { name: /WhatsApp/ }),
          `WhatsApp in the menu at ${width}px`,
        ).toBeVisible();
        // Every one of them has to be legible on the dark panel at every phone width.
        for (const ink of await drawerInk(menu)) {
          expect(ink.ratio, `menu action readable at ${width}px: ${ink.text}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test("frames the hero photo for the phone instead of clipping it", async ({ page }) => {
    for (const width of [320, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      await settle(page);
      test.skip(
        (await page.locator(".hero__slide-img").count()) === 0,
        "No hero photos published in this database.",
      );

      const hero = await page.evaluate((at) => {
        const size = (selector: string) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`Missing ${selector} at ${at}px`);
          const r = el.getBoundingClientRect();
          return { width: r.width, height: r.height, right: r.right };
        };
        const stage = document.querySelector<HTMLElement>(".hero.hero--stage");
        if (!stage) throw new Error(`Missing the stage hero at ${at}px`);
        const cta = document.querySelector(".hero__actions .btn");
        if (!cta) throw new Error(`Missing the hero call to action at ${at}px`);
        const ctaBox = cta.getBoundingClientRect();
        return {
          media: size(".hero__media"),
          slide: size(".hero__slide-img"),
          stageOverflow: stage.scrollWidth - stage.clientWidth,
          headline: (document.querySelector(".hero__copy h1")?.getBoundingClientRect().height ?? 0) > 0,
          cta: { width: ctaBox.width, height: ctaBox.height, bottom: ctaBox.bottom },
          innerHeight: window.innerHeight,
        };
      }, width);

      /*
       * The stage sizes its photo with `inset: 0`, and an aspect ratio on a box whose height is
       * already definite wins over those insets. A leftover 4/3 rule from the two-column hero did
       * exactly that: 1035px of photo on a 390px phone, cropped to its own left edge by the
       * section's `overflow: clip`, with object-fit and object-position deciding nothing.
       */
      expect(hero.media.width, `media fills the viewport at ${width}px`).toBeCloseTo(width, 0);
      expect(hero.slide.width, `slide fills the viewport at ${width}px`).toBeCloseTo(width, 0);
      expect(hero.stageOverflow, `hero overflow at ${width}px`).toBeLessThanOrEqual(0);

      // The call to action is the reason the section exists; it stays above the fold and tappable.
      expect(hero.cta.bottom, `call to action above the fold at ${width}px`).toBeLessThanOrEqual(
        hero.innerHeight,
      );
      expect(hero.cta.height, `call to action target at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(hero.cta.width, `call to action width at ${width}px`).toBeLessThanOrEqual(width);
      expect(hero.headline, `headline laid out at ${width}px`).toBe(true);
    }
  });

  test("switches the bar and the menu to the dashboard as soon as a session exists", async ({ page }) => {
    // The server saw no cookie, so the first paint is the visitor pair. The shared client
    // session store then answers, and the bar has to follow it without a reload.
    await page.route("**/api/auth/get-session", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            user: {
              id: "64b0000000000000000000aa",
              name: "Session Probe",
              email: "session-probe@example.com",
              emailVerified: true,
              role: "Member",
              twoFactorEnabled: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            session: {
              id: "64b0000000000000000000bb",
              userId: "64b0000000000000000000aa",
              token: "session-probe-token",
              expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
            },
          },
        }),
      }),
    );

    await page.goto("/");
    await settle(page);

    const dashboard = authPair(page).getByRole("link", { name: "Dashboard" });
    await expect(dashboard).toBeVisible();
    await expect(dashboard).toHaveAttribute("href", "/dashboard");
    await expect(authPair(page).getByRole("link", { name: "Sign up" })).toHaveCount(0);

    // The menu is the same component, so it agrees with the bar rather than showing the
    // visitor pair behind it. The toggle only exists below the header breakpoint.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog", { name: "Site menu" });
    await expect(menu.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Sign up" })).toHaveCount(0);
  });
});

const harness = process.env.SKELETON_HARNESS_AUTH === "1";

test.describe("signed-in membership journey", () => {
  test.skip(
    !harness,
    "Set SKELETON_HARNESS_AUTH=1 against a dev server using the isolated demo database to exercise the signed-in journey.",
  );

  const email = process.env.DEMO_MEMBER_EMAIL ?? "member.verify.1796394558@example.com";
  const password = process.env.DEMO_PASSWORD ?? "Long-secure-Password1!";

  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await settle(page);
    await page.locator("#login-email").fill(email);
    await page.locator("#login-password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/(dashboard|account|admin|reception|trainer)/, { timeout: 45_000 });
  });

  test("offers a member the dashboard instead of any join action", async ({ page }) => {
    await page.goto("/");
    await settle(page);

    const bar = authPair(page);
    await expect(bar.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
    await expect(bar.getByRole("link", { name: "Sign up" })).toHaveCount(0);
    await expect(bar.getByRole("link", { name: "Log in" })).toHaveCount(0);

    // /dashboard is the role dispatcher: one destination, and the account's own role decides
    // where it lands. A member without a subscription ends up on their account screen.
    await bar.getByRole("link", { name: "Dashboard" }).click();
    await page.waitForURL(/\/(account|membership)/, { timeout: 20_000 });
  });

  test("sends a member around registration and onto the plan they picked", async ({ page }) => {
    await page.goto("/pricing");
    await settle(page);

    const cta = page.locator(".pricing-plans__cta").first();
    await expect(cta).toHaveAttribute("href", /^\/membership\?plan=[0-9a-f]{24}$/);
    await cta.click();
    await page.waitForURL(/\/membership\?plan=/, { timeout: 20_000 });

    // The plan the visitor arrived with is the plan the workspace marks.
    const plan = new URL(page.url()).searchParams.get("plan");
    await expect(page.locator(`[data-selected-plan="${plan}"]`)).toBeVisible();
  });

  test("returns the bar to the visitor actions when the session stops working", async ({ page }) => {
    // A real cookie is in the jar from sign-in, so this is an expired session rather than a
    // stub: the next read comes back with nobody in it and the header must follow.
    await page.goto("/");
    await settle(page);
    await expect(authPair(page).getByRole("link", { name: "Dashboard" })).toBeVisible();

    await page.route("**/api/auth/get-session", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: null }),
      }),
    );
    await page.reload({ waitUntil: "networkidle" });

    // The server no longer sees a session either, so the signed-out pair is the honest answer.
    await expect(authPair(page).getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(authPair(page).getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  });
});
