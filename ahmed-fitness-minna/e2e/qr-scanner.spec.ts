import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "@playwright/test";
import { QRCodeSVG } from "qrcode.react";

test("the browser QR decoder reads a membership pass code", async ({ page }) => {
  const passCode = `AFM1.${"a".repeat(43)}`;
  const svg = renderToStaticMarkup(
    createElement(QRCodeSVG, { value: passCode, size: 256, level: "M" }),
  );
  const imageSvg = svg.replace(
    "<svg ",
    '<svg xmlns="http://www.w3.org/2000/svg" ',
  );
  const image = `data:image/svg+xml;base64,${Buffer.from(imageSvg).toString("base64")}`;

  await page.setContent(`<img id="membership-pass" src="${image}" alt="Test QR code">`);
  await expect(page.locator("#membership-pass")).toHaveJSProperty("complete", true);
  await expect.poll(() =>
    page.locator("#membership-pass").evaluate((element) =>
      (element as HTMLImageElement).naturalWidth,
    ),
  ).toBeGreaterThan(0);
  await page.addScriptTag({
    path: resolve(process.cwd(), "node_modules/@zxing/browser/umd/zxing-browser.min.js"),
  });

  const decoded = await page.evaluate(async () => {
    const target = window as Window & {
      ZXingBrowser?: {
        BrowserQRCodeReader: new () => {
          decodeFromImageElement(image: HTMLImageElement): Promise<{ getText(): string }>;
        };
      };
    };
    const imageElement = document.querySelector<HTMLImageElement>("#membership-pass");
    if (!target.ZXingBrowser || !imageElement) {
      throw new Error("The QR decoder or test image was unavailable.");
    }
    const reader = new target.ZXingBrowser.BrowserQRCodeReader();
    try {
      return (await reader.decodeFromImageElement(imageElement)).getText();
    } catch (error) {
      throw new Error(
        error instanceof Error ? `${error.name}: ${error.message}` : String(error),
      );
    }
  });

  expect(decoded).toBe(passCode);
});
