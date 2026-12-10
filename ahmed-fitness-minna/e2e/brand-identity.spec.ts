import {
  expect as baseExpect,
  test,
  type Browser,
  type Page,
} from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

const expect = baseExpect.configure({ timeout: 30_000 });

const enabled = process.env.SKELETON_HARNESS_AUTH === "1";

test.skip(
  !enabled,
  "Set SKELETON_HARNESS_AUTH=1 against the isolated demo database to render the branded workspaces.",
);

const ROLES = {
  owner: { email: process.env.DEMO_OWNER_EMAIL ?? "", landing: /\/admin/, route: "/admin" },
  member: { email: process.env.DEMO_MEMBER_EMAIL ?? "", landing: /\/account/, route: "/account" },
  trainer: { email: process.env.DEMO_TRAINER_EMAIL ?? "", landing: /\/trainer/, route: "/trainer" },
  reception: { email: process.env.DEMO_RECEPTION_EMAIL ?? "", landing: /\/reception/, route: "/reception" },
} as const;
type Role = keyof typeof ROLES;
const PASSWORD = process.env.DEMO_PASSWORD ?? "";

const stateDir = path.resolve(".playwright-artifacts/brand-identity-session");
const shotDir = path.resolve(".playwright-artifacts/brand-identity");
const widths = [375, 430, 768, 1366, 1920] as const;
const iconLadder = [14, 16, 18, 20, 24, 32, 48] as const;

/**
 * `next dev` can answer the not-found page for `/login` while it is still reconciling `.next`, and
 * an unbounded `fill` against a missing field then stalls until the test timeout hides the cause.
 * The form is waited for explicitly, the navigation is retried, and the failure names the status.
 * The settled load is not optional detail: the fields are controlled React state, so filling before
 * hydration writes values that hydration resets to empty and the click then submits nothing.
 */
async function openLoginPage(page: Page) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const response = await page.goto("/login", { waitUntil: "domcontentloaded" });
    const ready = await page
      .waitForSelector("#login-email", { state: "visible", timeout: 20_000 })
      .then(() => page.waitForLoadState("networkidle"))
      .then(() => true, () => false);
    if (ready) return;
    if (attempt === 3) {
      const heading = (await page.locator("h1").first().textContent())?.trim() ?? "";
      throw new Error(`/login served no usable sign-in form (HTTP ${response?.status()}, "${heading}")`);
    }
    await page.waitForTimeout(2_000);
  }
}

/**
 * Signed in on first use, from inside the test rather than a `beforeAll`: the harness serves
 * `next dev`, so four cold landing-route compiles do not fit the default 60s hook budget the way
 * they fit a test timeout. One promise per role keeps the sign-in to four across the suite.
 */
const sessions = new Map<Role, Promise<void>>();

function session(browser: Browser, role: Role): Promise<void> {
  let existing = sessions.get(role);
  if (!existing) {
    existing = (async () => {
      mkdirSync(stateDir, { recursive: true });
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        await openLoginPage(page);
        await page.locator("#login-email").fill(ROLES[role].email, { timeout: 20_000 });
        await page.locator("#login-password").fill(PASSWORD, { timeout: 20_000 });
        await page.getByRole("button", { name: "Sign in" }).click({ timeout: 20_000 });
        await page.waitForURL(ROLES[role].landing, { timeout: 120_000 });
        await page.waitForLoadState("networkidle");
        await context.storageState({ path: path.join(stateDir, `${role}.json`) });
      } catch (error) {
        throw new Error(`${role} could not sign in: ${String(error)}`);
      } finally {
        await context.close().catch(() => {});
      }
    })();
    sessions.set(role, existing);
  }
  return existing;
}

async function open(browser: Browser, role: Role, source: string) {
  await session(browser, role);
  const context = await browser.newContext({ storageState: path.join(stateDir, `${role}.json`) });
  const page = await context.newPage();
  await page.goto(source, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

/** A lockup drawn outside its own aspect ratio is the failure mode a label check cannot catch. */
async function assertLogosUndistorted(page: Page, where: string) {
  const distorted = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLImageElement>("img.logo-mark, .logo img, .auth-screen__logo img"))
      .filter((img) => img.complete && img.naturalWidth > 0)
      .map((img) => ({
        src: img.currentSrc.slice(-40),
        natural: +(img.naturalWidth / img.naturalHeight).toFixed(2),
        drawn: +(img.getBoundingClientRect().width / img.getBoundingClientRect().height).toFixed(2),
      }))
      .filter((entry) => Math.abs(entry.natural - entry.drawn) > 0.06),
  );
  expect(distorted, `${where} draws a logo outside its natural ratio`).toEqual([]);
}

/** DESIGN.md rule 8: a control that shows only an icon has to carry its own name. */
async function assertIconOnlyControlsAreNamed(page: Page, where: string) {
  const unnamed = await page.evaluate(() =>
    Array.from(document.querySelectorAll("button, a"))
      .filter((el) => {
        const text = (el.textContent ?? "").trim();
        return (
          text.length === 0 &&
          el.querySelector("svg") !== null &&
          !el.getAttribute("aria-label") &&
          !el.getAttribute("title") &&
          !el.hasAttribute("aria-labelledby")
        );
      })
      .map((el) => el.className || el.tagName),
  );
  expect(unnamed, `${where} has an icon-only control without an accessible name`).toEqual([]);
}

test.describe("brand identity surfaces", () => {
  test("public brand sheet holds the contract", async ({ page }) => {
    test.setTimeout(240_000);
    mkdirSync(shotDir, { recursive: true });
    await page.setViewportSize({ width: 1920, height: 1200 });
    await page.goto("/ui-gallery", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    await assertLogosUndistorted(page, "/ui-gallery");
    await assertIconOnlyControlsAreNamed(page, "/ui-gallery");
    await page.locator("[data-brand-sheet]").first().screenshot({ path: path.join(shotDir, "brand-sheet-1920.png") });

    await page.setViewportSize({ width: 375, height: 900 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll, "brand sheet overflows at 375px").toBeLessThanOrEqual(overflow.client + 1);
    await page.locator("[data-brand-sheet]").first().screenshot({ path: path.join(shotDir, "brand-sheet-375.png") });

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    await assertLogosUndistorted(page, "/login");
    await assertIconOnlyControlsAreNamed(page, "/login");
    await page.screenshot({ path: path.join(shotDir, "login-1280.png"), fullPage: true });
  });

  test("document head ships the brand icon and an installable manifest", async ({ page, request }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const iconHref = await page.getAttribute('link[rel="icon"]', "href");
    expect(iconHref, "the head declares no favicon").toBeTruthy();
    expect(
      await page.getAttribute('link[rel="apple-touch-icon"]', "href"),
      "the head declares no apple touch icon",
    ).toBe(iconHref);

    const manifestHref = await page.getAttribute('link[rel="manifest"]', "href");
    expect(manifestHref, "the head links no web app manifest").toBeTruthy();
    const manifestResponse = await request.get(String(manifestHref));
    expect(manifestResponse.ok(), `the manifest answered ${manifestResponse.status()}`).toBe(true);
    const manifest = await manifestResponse.json();

    // The identity comes from the seeded CMS branding, so renaming the gym renames the app.
    expect(manifest).toMatchObject({
      name: "LAMAR FITNESS — SAMPLE",
      short_name: "LAMAR",
      start_url: "/",
      scope: "/",
      display: "standalone",
      theme_color: "#0A0A0A",
      background_color: "#0A0A0A",
    });

    for (const entry of manifest.icons as { src: string }[]) {
      const served = await request.get(entry.src);
      expect(served.ok(), `${entry.src} is declared by the manifest but not served`).toBe(true);
      expect(served.headers()["content-type"], `${entry.src} is not a PNG`).toContain("image/png");
    }
  });

  for (const width of widths) {
    test(`no horizontal overflow across the workspaces at ${width}px`, async ({ browser }) => {
      test.setTimeout(600_000);
      for (const role of Object.keys(ROLES) as Role[]) {
        const { context, page } = await open(browser, role, ROLES[role].route);
        try {
          await page.setViewportSize({ width, height: 1000 });
          await page.waitForTimeout(200);
          const box = await page.evaluate(() => ({
            scroll: document.documentElement.scrollWidth,
            client: document.documentElement.clientWidth,
          }));
          expect(box.scroll, `${ROLES[role].route} overflows at ${width}px`).toBeLessThanOrEqual(box.client + 1);
        } finally {
          await context.close();
        }
      }
    });
  }

  test("each workspace keeps its lockup, icon scale and numerals", async ({ browser }) => {
    test.setTimeout(600_000);
    mkdirSync(shotDir, { recursive: true });
    let provenTabular = 0;
    for (const role of Object.keys(ROLES) as Role[]) {
      const route = ROLES[role].route;
      const { context, page } = await open(browser, role, route);
      try {
        await page.setViewportSize({ width: 1440, height: 1100 });
        await assertLogosUndistorted(page, route);
        await assertIconOnlyControlsAreNamed(page, route);
        const marks = await page.evaluate(() => ({
          iconSizes: Array.from(document.querySelectorAll("svg[viewBox='0 0 24 24']")).map(
            (svg) => svg.getBoundingClientRect().width,
          ),
          numeralsToken: getComputedStyle(document.documentElement)
            .getPropertyValue("--type-numerals")
            .trim(),
          // Everything the route currently uses as a value surface: table cells, definition
          // values, metric figures, counters, and the card headings that stand in for stats.
          numeralSurfaces: Array.from(
            document.querySelectorAll("td, dd, strong, h2, [class$='__count'], [class$='__counter']"),
          )
            // A wrapper like `.dash-top-members__count` holds the figure in a child; the child is
            // the surface the rule applies to, so containers are left out to avoid a false claim.
            .filter((el) => el.querySelector("td, dd, strong, h2") === null)
            .filter((el) => /\d/.test(el.textContent ?? ""))
            .map((el) => ({
              text: (el.textContent ?? "").trim().slice(0, 24),
              tabular: getComputedStyle(el).fontVariantNumeric.includes("tabular-nums"),
            })),
        }));
        const offLadder = marks.iconSizes.filter(
          (px) => px > 0 && !iconLadder.some((step) => Math.abs(px - step) < 0.6),
        );
        expect(offLadder, `${route} renders an icon off the ICON_SIZES ladder`).toEqual([]);
        expect(marks.numeralsToken, `${route} has no --type-numerals token`).toBe("tabular-nums");
        // A desk with nobody checked in renders no figures at all, so this route can only promise
        // that nothing on screen breaks the rule. The suite-level count below proves the rule bites.
        const unaligned = marks.numeralSurfaces.filter((entry) => !entry.tabular);
        expect(
          unaligned.map((entry) => entry.text),
          `${route} renders figures without the numerals role`,
        ).toEqual([]);
        provenTabular += marks.numeralSurfaces.length - unaligned.length;
        await page.screenshot({ path: path.join(shotDir, `${route.slice(1)}-1440.png`), fullPage: true });
      } finally {
        await context.close();
      }
    }
    expect(
      provenTabular,
      "no workspace renders a digit-bearing value surface with the numerals role",
    ).toBeGreaterThan(0);
  });
});
