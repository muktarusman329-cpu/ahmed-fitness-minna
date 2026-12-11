import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { prepareReceiptLogos, readBrandLogoDataUri } from "@/server/brand-logo";

/** The marks the CMS config points at, so a rename in the brand asset is caught here too. */
const HEADER = "/content/logo-full.png";
const ON_LIGHT = "/content/brand/lamar-logo-dark.png";

describe("prepareReceiptLogos", () => {
  it("flattens each mark onto its destination surface as an opaque JPEG", async () => {
    const logos = await prepareReceiptLogos({ header: HEADER, watermark: ON_LIGHT });

    expect(logos).not.toBeNull();
    for (const raster of [logos!.header, logos!.watermark]) {
      expect(raster.jpeg.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
      expect(raster.jpeg[raster.jpeg.length - 1]).toBe(0xd9);
      expect(raster.jpeg[raster.jpeg.length - 2]).toBe(0xff);
      expect(raster.width).toBeGreaterThan(0);
      expect(raster.height).toBeGreaterThan(0);
    }
    // Flattening has to preserve the ratio, or the embedded mark is a stretched logo.
    expect(logos!.header.width / logos!.header.height).toBeCloseTo(1916 / 474, 1);
    expect(logos!.watermark.width / logos!.watermark.height).toBeCloseTo(1952 / 490, 1);
  });

  it("keeps the paper watermark faint enough to read text through", async () => {
    const logos = await prepareReceiptLogos({ header: HEADER, watermark: ON_LIGHT });
    // A full-strength mark over white bottoms out near the artwork's own luminance (~27), so these
    // floors only hold if the 6% fade was really baked into the pixels.
    const watermark = await sharp(logos!.watermark.jpeg).stats();
    const header = await sharp(logos!.header.jpeg).stats();

    for (const channel of watermark.channels) {
      expect(channel.min).toBeGreaterThan(230);
      expect(channel.mean).toBeGreaterThan(250);
    }
    expect(watermark.channels[0].mean).toBeGreaterThan(header.channels[0].mean + 60);
  });

  it("reuses the header artwork when the light-surface mark is not configured", async () => {
    const logos = await prepareReceiptLogos({ header: HEADER, watermark: null });

    expect(logos).not.toBeNull();
    expect(logos!.watermark.width / logos!.watermark.height).toBeCloseTo(1916 / 474, 1);
  });

  it("issues no logos rather than failing a receipt, whatever the CMS holds", async () => {
    expect(await prepareReceiptLogos({ header: null })).toBeNull();
    expect(await prepareReceiptLogos({ header: "   " })).toBeNull();
    expect(await prepareReceiptLogos({ header: "/content/not-a-real-mark.png" })).toBeNull();
  });

  it("refuses a stored asset path that is not a same-origin file under public", async () => {
    expect(await prepareReceiptLogos({ header: "/../package.json" })).toBeNull();
    expect(await prepareReceiptLogos({ header: "//cdn.example/logo.png" })).toBeNull();
    expect(await prepareReceiptLogos({ header: "content/logo-full.png" })).toBeNull();
    expect(await prepareReceiptLogos({ header: "/content/.\u0000/logo-full.png" })).toBeNull();
  });
});

describe("readBrandLogoDataUri", () => {
  it("inlines the mark so a canvas can rasterise it without any fetch", async () => {
    const dataUri = await readBrandLogoDataUri(HEADER);

    expect(dataUri).toMatch(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
  });

  it("returns null instead of a broken reference", async () => {
    expect(await readBrandLogoDataUri(null)).toBeNull();
    expect(await readBrandLogoDataUri("")).toBeNull();
    expect(await readBrandLogoDataUri("/content/not-a-real-mark.png")).toBeNull();
  });
});
