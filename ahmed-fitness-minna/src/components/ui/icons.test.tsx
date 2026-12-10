import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BellIcon,
  CloseIcon,
  ICON_REGISTRY,
  ICON_SIZES,
  StatusIcon,
  UsersIcon,
  XIcon,
  type StatusTone,
} from "@/components/ui/Icons";

/**
 * The icon module is the contract DESIGN.md rule 8 describes: one grid, one stroke, decorative by
 * default. These invariants are what stop a new glyph from arriving on a 20px grid at weight 1.7,
 * which is how the app ended up with five competing icon "families" in the first place.
 */
describe("icon system", () => {
  it("draws every registered glyph on the same grid with the same stroke", () => {
    const entries = Object.entries(ICON_REGISTRY);
    expect(entries.length).toBeGreaterThan(40);
    for (const [name, Icon] of entries) {
      const markup = renderToStaticMarkup(<Icon size="feature" />);
      expect(markup, name).toContain('viewBox="0 0 24 24"');
      expect(markup, name).toContain('stroke="currentColor"');
      expect(markup, name).toContain('stroke-width="2"');
      expect(markup, name).toContain('fill="none"');
    }
  });

  it("keeps glyphs decorative unless a surface opts out", () => {
    for (const [name, Icon] of Object.entries(ICON_REGISTRY)) {
      const markup = renderToStaticMarkup(<Icon />);
      expect(markup, name).toContain('aria-hidden="true"');
      expect(markup, name).toContain('focusable="false"');
    }
    expect(renderToStaticMarkup(<UsersIcon aria-hidden={false} />)).not.toContain('aria-hidden="true"');
  });

  it("defaults to the feature step and resolves a named step to pixels", () => {
    expect(renderToStaticMarkup(<BellIcon />)).toContain('width="24"');
    for (const [step, px] of Object.entries(ICON_SIZES)) {
      const markup = renderToStaticMarkup(<BellIcon size={step as keyof typeof ICON_SIZES} />);
      expect(markup, step).toContain(`width="${px}"`);
      expect(markup, step).toContain(`height="${px}"`);
    }
  });

  it("treats XIcon as an alias rather than a second drawing", () => {
    expect(XIcon).toBe(CloseIcon);
  });

  it("draws the four status tones as four distinct glyphs", () => {
    const tones: StatusTone[] = ["success", "error", "warning", "info"];
    const markup = tones.map((tone) => renderToStaticMarkup(<StatusIcon tone={tone} size="control" />));
    for (const item of markup) {
      expect(item).toContain('width="18"');
      expect(item).toContain('viewBox="0 0 24 24"');
    }
    expect(new Set(markup).size).toBe(tones.length);
  });
});
