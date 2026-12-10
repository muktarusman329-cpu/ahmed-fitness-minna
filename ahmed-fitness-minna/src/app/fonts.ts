import { Manrope, Sora, Space_Mono } from "next/font/google";

// Display: Sora (variable, 100–800). Used for headings only.
export const sora = Sora({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sora",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

// Interface/body: Manrope (variable, 200–800).
export const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-manrope",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

// Accent: Space Mono (static 400/700) for labels, codes and references.
export const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
  variable: "--font-space-mono",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export const fontVariables = [sora.variable, manrope.variable, spaceMono.variable].join(" ");
