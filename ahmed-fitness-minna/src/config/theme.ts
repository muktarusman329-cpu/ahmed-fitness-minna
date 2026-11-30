export const BASE_COLORS = {
  navy900: "#0F172A",
  navy800: "#131C31",
  navy700: "#1B2640",
  lilac: "#EDE9FE",
  textSecondary: "#A9B0C9",
  error: "#F87171",
  success: "#34D399",
} as const;

export const DEFAULT_PRIMARY = "#7C3AED";
export const DEFAULT_ACCENT = "#22D3EE";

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
  const primaryHover = mix(primary, "#000000", 0.12);
  const primaryPressed = mix(primary, "#000000", 0.24);
  const lavender = mix(primary, "#FFFFFF", 0.52);
  const lilac = mix(primary, "#FFFFFF", 0.9);

  const checks = [
    check("White text on the primary button", "#FFFFFF", primary),
    check("White text on the primary hover colour", "#FFFFFF", primaryHover),
    check("Lavender links on navy", lavender, BASE_COLORS.navy900),
    check("Lilac body text on navy", lilac, BASE_COLORS.navy900),
    check("Navy text on the accent colour", BASE_COLORS.navy900, accent),
    check("Accent on navy", accent, BASE_COLORS.navy900, 3),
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
      "--violet-600": tokens.primary,
      "--violet-700": tokens.primaryHover,
      "--violet-800": tokens.primaryPressed,
      "--cyan-400": tokens.accent,
      "--lavender-400": tokens.lavender,
      "--lilac-100": tokens.lilac,
      "--glow": tokens.glow,
      "--primary-soft": tokens.primarySoft,
      "--primary-border": tokens.primaryBorder,
      "--accent-soft": tokens.accentSoft,
    },
  };
}
