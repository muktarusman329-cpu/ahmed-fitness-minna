/** Only the palette entries the contrast assertions below measure; the CSS owns the rest. */
export const BASE_COLORS = {
  softWhite: "#F3F3F3",
  textSecondary: "#6B6B6B",
} as const;

export const DEFAULT_PRIMARY = "#0A0A0A";
export const DEFAULT_ACCENT = "#E02020";
export const ACCENT_TEXT_ON_LIGHT = "#B31515";

export type ThemeTokens = {
  primary: string;
  primaryHover: string;
  primaryPressed: string;
  accent: string;
  lavender: string;
  lilac: string;
  glow: string;
  primarySoft: string;
  primaryBorder: string;
  accentSoft: string;
};

export type ContrastCheck = {
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  minimum: number;
  passes: boolean;
};

export type Theme = {
  tokens: ThemeTokens;
  cssVariables: Record<`--${string}`, string>;
  checks: ContrastCheck[];
};

/** Colours the procedural barbell may use, always derived from the config. */
export type PlatePalette = Record<"primary" | "accent" | "lavender", string>;

export function platePalette(theme: Theme): PlatePalette {
  return {
    primary: theme.tokens.primary,
    accent: theme.tokens.accent,
    lavender: theme.tokens.lavender,
  };
}

function channelToHex(value: number): string {
  return Math.round(value).toString(16).padStart(2, "0");
}

function parseHex(hex: string): [number, number, number] {
  const normalized = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`"${hex}" is not a six-digit hex colour.`);
  }
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

export function mix(from: string, to: string, weight: number): string {
  const [r1, g1, b1] = parseHex(from);
  const [r2, g2, b2] = parseHex(to);
  const clamped = Math.min(1, Math.max(0, weight));
  return `#${channelToHex(r1 + (r2 - r1) * clamped)}${channelToHex(g1 + (g2 - g1) * clamped)}${channelToHex(
    b1 + (b2 - b1) * clamped,
  )}`.toUpperCase();
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function check(
  label: string,
  foreground: string,
  background: string,
  minimum = 4.5,
): ContrastCheck {
  const ratio = Number(contrastRatio(foreground, background).toFixed(2));
  return { label, foreground, background, ratio, minimum, passes: ratio >= minimum };
}

export function createTheme(colors: { primary: string; accent: string }): Theme {
  const primary = colors.primary.toUpperCase();
  const accent = colors.accent.toUpperCase();
  // Dark surfaces lighten on hover; light primaries darken instead.
  const primaryIsDark = relativeLuminance(primary) < 0.5;
  const primaryHover = primaryIsDark
    ? mix(primary, "#FFFFFF", 0.14)
    : mix(primary, "#000000", 0.12);
  const primaryPressed = primaryIsDark
    ? mix(primary, "#FFFFFF", 0.24)
    : mix(primary, "#000000", 0.24);
  const lavender = mix(primary, "#FFFFFF", 0.8);
  const lilac = mix(primary, "#FFFFFF", 0.92);

  const checks = [
    check("White text on the obsidian button", "#FFFFFF", primary),
    check("White text on the obsidian hover colour", "#FFFFFF", primaryHover),
    check("White text on the signature red button", "#FFFFFF", accent),
    check("Signature red on obsidian", accent, primary, 3),
    check("Signature red text on soft white", ACCENT_TEXT_ON_LIGHT, BASE_COLORS.softWhite),
    check("Secondary text on soft white", BASE_COLORS.textSecondary, BASE_COLORS.softWhite),
  ];

  const failures = checks.filter((item) => !item.passes);
  if (failures.length > 0) {
    const detail = failures
      .map(
        (item) =>
          `${item.label}: ${item.foreground} on ${item.background} is ${item.ratio}:1, needs ${item.minimum}:1`,
      )
      .join("; ");
    throw new Error(`Theme contrast validation failed. ${detail}.`);
  }

  const tokens: ThemeTokens = {
    primary,
    primaryHover,
    primaryPressed,
    accent,
    lavender,
    lilac,
    glow: rgba(primary, 0.45),
    primarySoft: rgba(primary, 0.16),
    primaryBorder: rgba(primary, 0.35),
    accentSoft: rgba(accent, 0.14),
  };

  return {
    tokens,
    checks,
    cssVariables: {
      "--brand-ink": tokens.primary,
      "--brand-ink-hover": tokens.primaryHover,
      "--brand-ink-pressed": tokens.primaryPressed,
      "--brand-accent": tokens.accent,
      "--brand-neutral": tokens.lavender,
      "--brand-neutral-soft": tokens.lilac,
      "--brand-glow": tokens.glow,
      "--brand-ink-soft": tokens.primarySoft,
      "--brand-ink-border": tokens.primaryBorder,
      "--brand-accent-soft": tokens.accentSoft,
    },
  };
}
