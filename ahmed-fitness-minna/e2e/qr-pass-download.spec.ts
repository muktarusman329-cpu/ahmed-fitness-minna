import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, type Page } from "@playwright/test";
import { QRCodeSVG } from "qrcode.react";
import {
  QR_DOWNLOAD_PIXELS,
  QR_QUIET_ZONE_MODULES,
  buildQrRasterDocument,
  type QrPassBranding,
} from "../src/lib/qr-image";

/**
 * Verifies the artifact the "Download QR Code" button produces: the same standalone SVG document
 * the component builds, rasterised to a real PNG in a real browser and read back by a real QR
 * decoder. A pass that does not decode here would not scan at reception.
 */

const PASS_CODE = `AFM1.${"a".repeat(43)}`;
const ZXING_BUNDLE = resolve(process.cwd(), "node_modules/@zxing/browser/umd/zxing-browser.min.js");
const BRAND_MARK = resolve(process.cwd(), "public/content/brand/lamar-mark.png");

type QrDecoder = {
  BrowserQRCodeReader: new () => {
    decodeFromImageElement(image: HTMLImageElement): Promise<{ getText(): string }>;
  };
};

function renderedPass(): string {
  // The component renders level H so the centre mark can be paid for out of error correction.
  return renderToStaticMarkup(
    createElement(QRCodeSVG, { value: PASS_CODE, size: 220, level: "H", title: "Membership QR pass" }),
  );
}

/**
 * Rebuilds the component's download path in the browser: serialize the live `<svg>`, wrap it in the
 * standalone document, rasterise through an `<img>` + canvas, encode a PNG and decode that PNG.
 */
async function inspectDownloadedPass(
  page: Page,
  sourceMarkup: string,
  branding: QrPassBranding | null,
) {
  const raster = buildQrRasterDocument(sourceMarkup, { pixels: QR_DOWNLOAD_PIXELS, branding });
  expect(raster).not.toBeNull();
  const artifact = raster!;
  const codeModules = Number(/viewBox="0 0 (\d+) \1"/.exec(sourceMarkup)![1]);

  await page.setContent("<!doctype html><html><body></body></html>");
  await page.addScriptTag({ path: ZXING_BUNDLE });

  return {
    artifact,
    result: await page.evaluate(
      async ({ svg, source, modules, codeModules, quietZone }) => {
        // Mirror the component: the live <svg> is serialized before the builder consumes it.
        const host = document.createElement("div");
        host.innerHTML = source;
        const liveSvg = host.querySelector("svg");
        if (!liveSvg) throw new Error("The membership pass markup contained no svg element.");
        const serializedViewBox = liveSvg.getAttribute("viewBox");

        const loadImage = (imageSource: string) =>
          new Promise<HTMLImageElement>((resolveLoad, rejectLoad) => {
            const image = new Image();
            image.onload = () => resolveLoad(image);
            image.onerror = () => rejectLoad(new Error("The pass image could not be loaded."));
            image.src = imageSource;
          });

        const svgImage = await loadImage(
          `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
        );

        const canvas = document.createElement("canvas");
        canvas.width = svgImage.naturalWidth;
        canvas.height = svgImage.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("This browser exposed no 2d canvas context.");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(svgImage, 0, 0);

        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
        if (!blob) throw new Error("The pass could not be encoded as a PNG.");

        const pngUrl = URL.createObjectURL(blob);
        const pngImage = await loadImage(pngUrl);
        const target = window as Window & { ZXingBrowser?: QrDecoder };
        if (!target.ZXingBrowser) throw new Error("The QR decoder bundle did not load.");
        const reader = new target.ZXingBrowser.BrowserQRCodeReader();
        let decoded: string;
        try {
          decoded = (await reader.decodeFromImageElement(pngImage)).getText();
        } finally {
          URL.revokeObjectURL(pngUrl);
        }

        const modulePixels = canvas.width / modules;
        // Sample the middle of the quiet zone band rather than the very edge of the canvas.
        const inset = Math.floor((quietZone * modulePixels) / 2);
        const readPixel = (x: number, y: number) => {
          const value = context.getImageData(x, y, 1, 1).data;
          return [value[0], value[1], value[2], value[3]];
        };

        // Mid-quiet-zone on each side of the code, in module units so the branded frame is stepped
        // over rather than sampled. A tinted pixel here means the chrome ate into the scan margin.
        const frame = (modules - codeModules - quietZone * 2) / 2;
        const offset = frame + quietZone;
        const bandFrom = frame + quietZone / 2;
        const bandTo = modules - 1 - bandFrom;
        const centre = offset + codeModules / 2;
        const spot = (mx: number, my: number) =>
          readPixel(Math.round(mx * modulePixels), Math.round(my * modulePixels));
        const quiet = [
          { side: "left", pixel: spot(bandFrom, centre) },
          { side: "right", pixel: spot(bandTo, centre) },
          { side: "top", pixel: spot(centre, bandFrom) },
          { side: "bottom", pixel: spot(centre, bandTo) },
        ];
        const geometry = {
          frame,
          offset,
          codeModules,
          edge: modules,
          scale: modulePixels,
          bandFrom,
          bandTo,
          centre,
        };

        let darkPixels = 0;
        let colouredPixels = 0;
        const sample = context.getImageData(0, 0, canvas.width, canvas.height).data;
        // The centre sixth of the square code area: only the mark may put colour here, because the
        // modules themselves are pure black on white.
        const boxFrom = Math.floor(canvas.width * 0.4);
        const boxTo = Math.ceil(canvas.width * 0.6);
        let centreColoured = 0;
        for (let y = 0, index = 0; y < canvas.height; y += 1) {
          for (let x = 0; x < canvas.width; x += 1, index += 4) {
            const red = sample[index];
            const green = sample[index + 1];
            const blue = sample[index + 2];
            if (red < 128) darkPixels += 1;
            const spread = Math.max(red, green, blue) - Math.min(red, green, blue);
            if (spread > 24) {
              colouredPixels += 1;
              if (x >= boxFrom && x <= boxTo && y >= boxFrom && y <= boxTo) centreColoured += 1;
            }
          }
        }

        return {
          decoded,
          serializedViewBox,
          blobType: blob.type,
          blobSize: blob.size,
          width: canvas.width,
          height: canvas.height,
          modulePixels,
          edges: [
            readPixel(inset, inset),
            readPixel(canvas.width - inset, inset),
            readPixel(inset, canvas.height - inset),
            readPixel(canvas.width - inset, canvas.height - inset),
          ],
          quiet,
          geometry,
          darkPixels,
          colouredPixels,
          centreColoured,
        };
      },
      {
        svg: artifact.svg,
        source: sourceMarkup,
        modules: artifact.modules,
        codeModules,
        quietZone: QR_QUIET_ZONE_MODULES,
      },
    ),
  };
}

test("the downloaded membership pass rasterises to a scannable PNG with a quiet zone", async ({
  page,
}) => {
  const markup = renderedPass();
  const { artifact, result } = await inspectDownloadedPass(page, markup, null);

  // The saved PNG encodes exactly the pass token, and nothing was clipped.
  expect(result.decoded).toBe(PASS_CODE);
  expect(result.blobType).toBe("image/png");
  expect(result.blobSize).toBeGreaterThan(0);
  expect(result.width).toBe(artifact.pixels);
  expect(result.height).toBe(artifact.pixels);
  expect(result.width % artifact.modules).toBe(0);
  // The serialized live svg keeps the source geometry, so the builder sees the same document.
  expect(result.serializedViewBox).toBe(/viewBox="([^"]+)"/.exec(markup)![1]);
  // Four modules of opaque white on every edge, so scanners can locate the code.
  // Each module lands on a whole number of pixels, so the saved code stays sharp.
  expect(Number.isInteger(result.modulePixels)).toBe(true);
  for (const edge of result.edges) {
    expect(edge).toEqual([255, 255, 255, 255]);
  }
  expect(result.darkPixels).toBeGreaterThan(0);
  // An unbranded pass stays monochrome, so no brand pixels leak into the fallback path.
  expect(result.colouredPixels).toBe(0);
});

test("the branded pass still decodes to the membership token", async ({ page }) => {
  const logoDataUri = `data:image/png;base64,${readFileSync(BRAND_MARK).toString("base64")}`;
  const markup = renderedPass();
  const { artifact, result } = await inspectDownloadedPass(page, markup, {
    wordmark: "LAMAR FITNESS",
    logoDataUri,
    accent: "#E02020",
  });

  // Branding is decoration: the payload reception scans is untouched.
  expect(result.decoded).toBe(PASS_CODE);
  expect(result.blobType).toBe("image/png");
  expect(result.width).toBe(artifact.pixels);
  expect(result.width % artifact.modules).toBe(0);
  // The wordmark band extends the canvas below the square code area instead of shrinking it.
  expect(result.height).toBe(artifact.heightPixels);
  expect(result.height).toBeGreaterThan(result.width);
  for (const probe of result.quiet) {
    expect(probe.pixel, `${probe.side} ${JSON.stringify(result.geometry)}`).toEqual([
      255, 255, 255, 255,
    ]);
  }
  // The mark, the frame and the wordmark all survive the canvas round-trip.
  expect(result.colouredPixels).toBeGreaterThan(500);
  expect(result.centreColoured).toBeGreaterThan(200);
});
