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
  it("derives the LAMAR tokens and passes every contrast check", () => {
    const theme = createTheme(defaults);

    expect(theme.tokens.primary).toBe("#0A0A0A");
    expect(theme.tokens.accent).toBe("#E02020");
    expect(theme.tokens.primaryHover).toBe(mix("#0A0A0A", "#FFFFFF", 0.14));
    expect(theme.tokens.primaryPressed).toBe(mix("#0A0A0A", "#FFFFFF", 0.24));
    expect(theme.tokens.glow).toBe("rgba(10, 10, 10, 0.45)");
    expect(theme.cssVariables["--brand-ink"]).toBe(theme.tokens.primary);
    expect(theme.cssVariables["--brand-accent"]).toBe(theme.tokens.accent);
    expect(theme.checks).toHaveLength(6);
    expect(theme.checks.every((check) => check.passes)).toBe(true);
  });

  it("rejects a primary colour that leaves white button text unreadable", () => {
    expect(() => createTheme({ primary: "#FACC15", accent: DEFAULT_ACCENT })).toThrow(
      /Theme contrast validation failed/,
    );
  });

  it("rejects an accent colour that disappears against the obsidian surface", () => {
    expect(() => createTheme({ primary: DEFAULT_PRIMARY, accent: "#0A0A0A" })).toThrow(/#0A0A0A/i);
  });

  it("always exposes the three plate tones", () => {
    const palette = platePalette(createTheme(defaults));
    expect(palette.primary).toBe("#0A0A0A");
    expect(palette.accent).toBe("#E02020");
    expect(palette.lavender).toBe(createTheme(defaults).tokens.lavender);
  });

  it("mixes channels predictably and clamps the weight", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix("#000000", "#FFFFFF", 2)).toBe("#FFFFFF");
    expect(mix("#000000", "#FFFFFF", -1)).toBe("#000000");
    expect(rgba("#E02020", 0.25)).toBe("rgba(224, 32, 32, 0.25)");
  });

  it("computes WCAG contrast between black and white", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 4);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 4);
  });

  it("rejects short or non-hex colours", () => {
    expect(() => createTheme({ primary: "#abc", accent: DEFAULT_ACCENT })).toThrow(/six-digit hex/);
    expect(() => contrastRatio("tomato", "#FFFFFF")).toThrow(/six-digit hex/);
  });
});
