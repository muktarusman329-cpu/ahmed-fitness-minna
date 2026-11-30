import { expect, test, type Page } from "@playwright/test";

const heroPanel = '[data-scene-panel="hero"]';

async function gotoHome(page: Page) {
  await page.goto("/");
  await page.waitForSelector(heroPanel);
}

test.describe("3D fallbacks", () => {
  test.use({ reducedMotion: "no-preference" });

  test("uses the poster when reduced motion is requested", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoHome(page);
    const panel = page.locator(heroPanel);

    await expect(panel).toHaveAttribute("data-scene-state", "poster");
    await expect(panel).toHaveAttribute("data-scene-reason", "reduced-motion");
    await expect(panel.locator("canvas")).toHaveCount(0);
    await expect(panel.locator("img.scene-poster")).toBeVisible();
  });

  test("uses the poster when WebGL is unavailable", async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (typeof type === "string" && type.toLowerCase().includes("webgl")) return null;
        return original.apply(this, [type, ...args] as never);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });

    await gotoHome(page);
    const panel = page.locator(heroPanel);
    await expect(panel).toHaveAttribute("data-scene-state", "poster");
    await expect(panel).toHaveAttribute("data-scene-reason", "no-webgl");
    await expect(page.locator(".scene-panel--plans .plate-fallback")).toBeVisible();
  });

  test("uses the poster on low-memory devices", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "deviceMemory", { configurable: true, get: () => 2 });
    });

    await gotoHome(page);
    const panel = page.locator(heroPanel);
    await expect(panel).toHaveAttribute("data-scene-state", "poster");
    await expect(panel).toHaveAttribute("data-scene-reason", "low-memory");
  });

  test("uses the poster on low-CPU devices", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "hardwareConcurrency", {
        configurable: true,
        get: () => 2,
      });
    });

    await gotoHome(page);
    const panel = page.locator(heroPanel);
    await expect(panel).toHaveAttribute("data-scene-state", "poster");
    await expect(panel).toHaveAttribute("data-scene-reason", "low-cpu");
  });

  test("uses the poster when the connection asks to save data", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "connection", {
        configurable: true,
        get: () => ({ saveData: true }),
      });
    });

    await gotoHome(page);
    const panel = page.locator(heroPanel);
    await expect(panel).toHaveAttribute("data-scene-state", "poster");
    await expect(panel).toHaveAttribute("data-scene-reason", "save-data");
  });
});

test.describe("live 3D scene", () => {
  test.use({ reducedMotion: "no-preference" });

  test("loads, pauses on request and falls back on context loss", async ({ page }) => {
    await gotoHome(page);
    const panel = page.locator(heroPanel);

    await expect(panel).toHaveAttribute("data-scene-state", "live", { timeout: 30_000 });
    await expect(panel.locator("canvas")).toHaveCount(1);

    const pause = panel.getByRole("button", { name: "Pause animation" });
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    await pause.click();
    await expect(panel.getByRole("button", { name: "Resume animation" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await panel.getByRole("button", { name: "Resume animation" }).click();
    await expect(panel.getByRole("button", { name: "Pause animation" })).toBeVisible();

    await panel.locator("canvas").evaluate((canvas) => {
      canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });

    await expect(panel).toHaveAttribute("data-scene-state", "poster");
    await expect(panel).toHaveAttribute("data-scene-reason", "context-lost");
    await expect(panel.locator("canvas")).toHaveCount(0);
    await expect(panel.locator("img.scene-poster")).toBeVisible();
  });
});
