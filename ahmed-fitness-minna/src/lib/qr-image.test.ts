import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import { describe, expect, it } from "vitest";
import {
  QR_DOWNLOAD_PIXELS,
  QR_QUIET_ZONE_MODULES,
  buildQrRasterDocument,
} from "@/lib/qr-image";

const PASS_CODE = `AFM1.${"a".repeat(43)}`;

function renderedPass(title?: string): string {
  return renderToStaticMarkup(
    createElement(QRCodeSVG, { value: PASS_CODE, size: 220, level: "M", title }),
  );
}

function moduleBody(markup: string): string {
  const openEnd = markup.indexOf(">");
  return markup.slice(openEnd + 1, markup.lastIndexOf("</svg>"));
}

describe("buildQrRasterDocument", () => {
  it("produces a standalone document a browser can rasterise", () => {
    const raster = buildQrRasterDocument(renderedPass("Membership QR pass"));

    expect(raster).not.toBeNull();
    expect(raster!.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" ')).toBe(true);
    expect(raster!.svg.endsWith("</svg>")).toBe(true);
    expect(raster!.svg).not.toContain("<!");
  });

  it("adds a four-module quiet zone and an opaque white background", () => {
    const source = renderedPass();
    const raster = buildQrRasterDocument(source);
    const sourceModules = Number(/viewBox="0 0 (\d+) \1"/.exec(source)![1]);

    expect(raster!.modules).toBe(sourceModules + QR_QUIET_ZONE_MODULES * 2);
    expect(raster!.svg).toContain(
      `<rect width="${raster!.modules}" height="${raster!.modules}" fill="#ffffff"/>`,
    );
    expect(raster!.svg).toContain(
      `<g transform="translate(${QR_QUIET_ZONE_MODULES} ${QR_QUIET_ZONE_MODULES})">`,
    );
    expect(Number(/width="(\d+)" height="(\d+)"/.exec(raster!.svg)![1])).toBe(
      Number(/width="(\d+)" height="(\d+)"/.exec(raster!.svg)![2]),
    );
  });

  it("copies the encoded modules verbatim so the payload cannot drift", () => {
    const source = renderedPass("Membership QR pass");
    const raster = buildQrRasterDocument(source);
    const sourceBody = moduleBody(source);

    expect(raster!.svg).toContain(sourceBody);
    expect(raster!.svg).toContain('fill="#FFFFFF"');
    expect(raster!.svg).toContain('shape-rendering="crispEdges"');
  });

  it("scales to whole modules so the saved image stays sharp", () => {
    const raster = buildQrRasterDocument(renderedPass());

    expect(raster!.pixels % raster!.modules).toBe(0);
    expect(raster!.pixels).toBeGreaterThanOrEqual(
      QR_DOWNLOAD_PIXELS - raster!.modules,
    );
    expect(raster!.pixels).toBeLessThan(QR_DOWNLOAD_PIXELS + raster!.modules);
  });

  it("honours an explicit pixel target and quiet zone", () => {
    const raster = buildQrRasterDocument(renderedPass(), { pixels: 400, quietZone: 2 });
    const sourceModules = Number(/viewBox="0 0 (\d+) \1"/.exec(renderedPass())![1]);

    expect(raster!.modules).toBe(sourceModules + 4);
    expect(raster!.pixels % raster!.modules).toBe(0);
    expect(raster!.svg).toContain('transform="translate(2 2)"');
  });

  it("rejects markup that is not a square QR document", () => {
    expect(buildQrRasterDocument("<svg><path/></svg>")).toBeNull();
    expect(buildQrRasterDocument('<svg viewBox="0 0 10 20"><path/></svg>')).toBeNull();
    expect(buildQrRasterDocument('<svg viewBox="0 1 10 10"><path/></svg>')).toBeNull();
    expect(buildQrRasterDocument('<svg viewBox="0 0 10 10">')).toBeNull();
    expect(buildQrRasterDocument('<svg viewBox="0 0 10 10"><path/></svg')).toBeNull();
    expect(buildQrRasterDocument("")).toBeNull();
  });

  it("emits no external references, so rasterising cannot fetch or taint the canvas", () => {
    const raster = buildQrRasterDocument(renderedPass("Membership QR pass"));

    expect(raster).not.toBeNull();
    expect(raster!.svg).not.toContain("href");
    expect(raster!.svg).not.toContain("xlink");
  });
});

const LOGO_URI = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
const BRAND = { wordmark: "LAMAR FITNESS", logoDataUri: LOGO_URI, accent: "#E02020" };

function sourceModules(markup: string): number {
  return Number(/viewBox="0 0 (\d+) \1"/.exec(markup)![1]);
}

describe("buildQrRasterDocument branding", () => {
  it("leaves the document byte-identical when no branding value survives validation", () => {
    const source = renderedPass();
    const plain = buildQrRasterDocument(source)!.svg;

    expect(buildQrRasterDocument(source, { branding: {} })!.svg).toBe(plain);
    expect(
      buildQrRasterDocument(source, {
        branding: { wordmark: "   ", logoDataUri: "https://cdn.example/logo.png", accent: "red" },
      })!.svg,
    ).toBe(plain);
  });

  it("adds the frame, the centre mark and the wordmark without editing the encoded modules", () => {
    const source = renderedPass("Membership QR pass");
    const raster = buildQrRasterDocument(source, { branding: BRAND })!;

    expect(raster.svg).toContain(moduleBody(source));
    expect(raster.svg).toContain('stroke="#E02020"');
    expect(raster.svg).toContain(`href="${LOGO_URI}"`);
    expect(raster.svg).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
    expect(raster.svg).toContain(">LAMAR FITNESS</text>");
  });

  it("keeps the four-module quiet zone inside the frame and reserves the band below the code", () => {
    const source = renderedPass();
    const raster = buildQrRasterDocument(source, { branding: BRAND })!;
    const edge = sourceModules(source) + QR_QUIET_ZONE_MODULES * 2 + 6;

    expect(raster.modules).toBe(edge);
    expect(raster.pixels % raster.modules).toBe(0);
    expect(raster.svg).toContain(`viewBox="0 0 ${edge} ${edge + 11}"`);
    // Three modules of frame padding, then the four-module quiet zone before the first code module.
    expect(raster.svg).toContain('transform="translate(7 7)"');
    expect(raster.heightPixels).toBeGreaterThan(raster.pixels);

    const baseline = Number(/<text[^>]*\by="([\d.]+)"/.exec(raster.svg)![1]);
    expect(baseline).toBeGreaterThan(edge);
    expect(baseline).toBeLessThan(edge + 11);
  });

  it("sizes the centre mark inside level H recovery and on whole modules", () => {
    const source = renderedPass();
    const modules = sourceModules(source);
    const raster = buildQrRasterDocument(source, { branding: BRAND })!;
    const plate = new RegExp(
      '<rect x="(\\d+)" y="(\\d+)" width="(\\d+)" height="\\3" rx="1\\.5" fill="#ffffff"/>',
    ).exec(raster.svg)!;

    const side = Number(plate[3]);
    expect(Number(plate[1])).toBe((modules - side) / 2);
    expect((modules - side) % 2).toBe(0);
    expect((side * side) / (modules * modules)).toBeLessThan(0.1);
  });

  it("escapes editable CMS copy instead of letting it become markup", () => {
    const raster = buildQrRasterDocument(renderedPass(), {
      branding: { wordmark: 'A & B <img src=x onerror="1">' },
    })!;

    expect(raster.svg).toContain("A &amp; B &lt;img src=x onerror=&quot;1&quot;&gt;");
    expect(raster.svg).not.toContain("<img src=x");
  });

  it("drops a remote logo and an unvalidated colour rather than trusting stored CMS values", () => {
    const source = renderedPass();
    const raster = buildQrRasterDocument(source, {
      branding: { logoDataUri: "https://cdn.example/logo.png", accent: "#E02020\" onload=\"x()" },
    })!;

    expect(raster.svg).not.toContain("<image");
    expect(raster.svg).not.toContain("stroke=");
    expect(raster.modules).toBe(sourceModules(source) + QR_QUIET_ZONE_MODULES * 2);
  });
});