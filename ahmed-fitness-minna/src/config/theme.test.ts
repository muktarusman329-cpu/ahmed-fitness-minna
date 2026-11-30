import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  createTheme,
  DEFAULT_ACCENT,
  DEFAULT_PRIMARY,
  mix,
  platePalette,
  rgba,
} from "./theme";

const defaults = { primary: DEFAULT_PRIMARY, accent: DEFAULT_ACCENT };

describe("theme", () => {
  it("derives the Midnight Neon tokens and passes every contrast check", () => {
    const theme = createTheme(defaults);

    expect(theme.tokens.primary).toBe("#7C3AED");
    expect(theme.tokens.accent).toBe("#22D3EE");
    expect(theme.tokens.primaryHover).toBe(mix("#7C3AED", "#000000", 0.12));
    expect(theme.tokens.primaryPressed).toBe(mix("#7C3AED", "#000000", 0.24));
    expect(theme.tokens.glow).toBe("rgba(124, 58, 237, 0.45)");
    expect(theme.cssVariables["--violet-600"]).toBe(theme.tokens.primary);
    expect(theme.cssVariables["--cyan-400"]).toBe(theme.tokens.accent);
    expect(theme.checks).toHaveLength(6);
    expect(theme.checks.every((check) => check.passes)).toBe(true);
  });

  it("rejects a primary colour that leaves white button text unreadable", () => {
    expect(() => createTheme({ primary: "#FACC15", accent: "#22D3EE" })).toThrow(
      /Theme contrast validation failed/,
    );
  });

  it("rejects an accent colour that cannot carry navy text", () => {
    expect(() => createTheme({ primary: "#7C3AED", accent: "#7C3AED" })).toThrow(/#0F172A/i);
  });

  it("always exposes the three plate tones", () => {
    const palette = platePalette(createTheme(defaults));
    expect(palette.primary).toBe("#7C3AED");
    expect(palette.accent).toBe("#22D3EE");
    expect(palette.lavender).toBe(createTheme(defaults).tokens.lavender);
  });

  it("mixes channels predictably and clamps the weight", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix("#000000", "#FFFFFF", 2)).toBe("#FFFFFF");
    expect(mix("#000000", "#FFFFFF", -1)).toBe("#000000");
    expect(rgba("#7C3AED", 0.25)).toBe("rgba(124, 58, 237, 0.25)");
  });

  it("computes WCAG contrast between black and white", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 4);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 4);
  });

  it("rejects short or non-hex colours", () => {
    expect(() => createTheme({ primary: "#abc", accent: "#22D3EE" })).toThrow(/six-digit hex/);
    expect(() => contrastRatio("tomato", "#FFFFFF")).toThrow(/six-digit hex/);
  });
});
