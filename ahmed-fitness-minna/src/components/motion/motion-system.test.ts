import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../..", import.meta.url));

const read = (path: string) => readFileSync(root + path, "utf8");

describe("motion system primitives", () => {
  it("exposes shared motion gating hooks", () => {
    const source = read("src/components/motion/useMotionAllowed.ts");
    expect(source).toContain('"(hover: hover) and (pointer: fine)"');
    expect(source).toContain('"(prefers-reduced-motion: reduce)"');
    expect(source).toMatch(/export function useMotionAllowed/);
    expect(source).toMatch(/export function useReducedMotion/);
  });

  it("keeps magnetic and tilt effects on rAF commits with listener cleanup", () => {
    for (const file of ["src/components/motion/Magnetic.tsx", "src/components/motion/TiltCard.tsx"]) {
      const source = read(file);
      expect(source).toContain("requestAnimationFrame");
      expect(source).toContain("removeEventListener");
      expect(source).toContain("cancelAnimationFrame");
      expect(source).toContain("useMotionAllowed");
    }
  });

  it("server-renders reveal content visible and only defers below the fold", () => {
    const source = read("src/components/motion/Reveal.tsx");
    expect(source).toContain('setAttribute("data-reveal", "pending")');
    expect(source).toContain("IntersectionObserver");
    expect(source).toContain("rect.top < window.innerHeight");
  });

  it("keeps images visible with reserved dimensions until they load", () => {
    const source = read("src/components/media/SmartImage.tsx");
    expect(source).toContain("aspectRatio");
    expect(source).toContain('data-state={state}');
    expect(source).toContain("smart-image__fallback");
    expect(source).toContain('alt={alt}');
  });

  it("mounts site effects only inside the marketing layout", () => {
    const layout = read("src/app/(marketing)/layout.tsx");
    expect(layout).toContain("SiteEffects");
    expect(layout).toContain("BackToTop");
  });
});

describe("motion system stylesheet", () => {
  const css = read("src/app/globals.css");

  it("defines shared motion tokens once", () => {
    for (const token of [
      "--motion-duration-fast",
      "--motion-duration-base",
      "--motion-duration-slow",
      "--motion-ease-standard",
      "--motion-ease-spring",
      "--motion-stagger",
      "--motion-reveal-distance",
      "--elevation-1",
      "--elevation-2",
    ]) {
      expect(css).toContain(token);
    }
  });

  it("styles the scrolled header state", () => {
    expect(css).toContain(".site-header.is-scrolled");
    expect(css).toContain("scroll-margin-top");
  });

  it("disables spotlight, cursor and reveals under reduced motion or touch", () => {
    expect(css).toContain(".cursor-spotlight");
    expect(css).toContain(".site-cursor__ring");
    expect(css).toContain(".back-to-top");
    const reduced = css.split("@media (prefers-reduced-motion: reduce)");
    expect(reduced.length).toBeGreaterThan(4);
  });
});
