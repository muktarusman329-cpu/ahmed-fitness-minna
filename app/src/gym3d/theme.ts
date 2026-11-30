/**
 * Midnight Neon theme. All colors and sizes are plain data so the components
 * stay props-only (no global state, no env vars).
 */
export interface GymTheme {
  /** Studio background, navy. */
  background: string;
  /** Violet glow behind the barbell. */
  glow: string;
  /** Opacity of the radial violet glow (0..1). */
  glowOpacity: number;
  /** Cyan rim light from behind. */
  rim: string;
  /** Lilac key light. */
  keyLight: string;
  /** Dark steel plate body. */
  plateSteel: string;
  /** Violet rubber coated plates (elite tier). */
  plateRubber: string;
  /** Brushed steel bar. */
  barSteel: string;
  /** Polished chrome collars. */
  chrome: string;
  /** Total bar length in scene units (~meters). */
  barLength: number;
  /** Grip shaft radius. */
  shaftRadius: number;
  /** Loading sleeve radius. */
  sleeveRadius: number;
  /** Loading sleeve length (per side). */
  sleeveLength: number;
  /** Chrome collar width. */
  collarWidth: number;
}

export const midnightNeon: GymTheme = {
  background: '#0F172A',
  glow: '#7C3AED',
  glowOpacity: 0.45,
  rim: '#22D3EE',
  keyLight: '#EDE9FE',
  plateSteel: '#262B36',
  plateRubber: '#5B21B6',
  barSteel: '#B9BEC9',
  chrome: '#F4F6FB',
  barLength: 2.2,
  shaftRadius: 0.014,
  sleeveRadius: 0.025,
  sleeveLength: 0.34,
  collarWidth: 0.05,
};

export function resolveTheme(overrides?: Partial<GymTheme>): GymTheme {
  return { ...midnightNeon, ...overrides };
}
