export type Tier = 'basic' | 'premium' | 'elite';

export type PlateKind = 'steel' | 'rubber';

export interface PlateSpec {
  /** Stable id, also used as animation key. */
  id: string;
  /** Outer radius in scene units. */
  radius: number;
  /** Plate thickness along the bar axis. */
  thickness: number;
  /** Dark steel or violet rubber coating. */
  kind: PlateKind;
}

/** Plates per side, ordered innermost -> outermost. */
export const TIER_PLATES: Record<Tier, readonly PlateSpec[]> = {
  basic: [
    { id: 'b0', radius: 0.12, thickness: 0.03, kind: 'steel' },
    { id: 'b1', radius: 0.105, thickness: 0.024, kind: 'steel' },
  ],
  premium: [
    { id: 'p0', radius: 0.17, thickness: 0.045, kind: 'steel' },
    { id: 'p1', radius: 0.14, thickness: 0.035, kind: 'steel' },
    { id: 'p2', radius: 0.12, thickness: 0.03, kind: 'steel' },
    { id: 'p3', radius: 0.105, thickness: 0.024, kind: 'steel' },
  ],
  elite: [
    { id: 'e0', radius: 0.225, thickness: 0.06, kind: 'rubber' },
    { id: 'e1', radius: 0.2, thickness: 0.055, kind: 'rubber' },
    { id: 'e2', radius: 0.17, thickness: 0.045, kind: 'steel' },
    { id: 'e3', radius: 0.14, thickness: 0.035, kind: 'steel' },
    { id: 'e4', radius: 0.12, thickness: 0.03, kind: 'steel' },
    { id: 'e5', radius: 0.105, thickness: 0.024, kind: 'steel' },
  ],
};

/** Chrome collars are exclusive to the elite tier. */
export const TIER_COLLARS: Record<Tier, boolean> = {
  basic: false,
  premium: false,
  elite: true,
};

/** Total width of one plate stack (per side). */
export function stackWidth(specs: readonly PlateSpec[]): number {
  return specs.reduce((sum, p) => sum + p.thickness, 0);
}

/**
 * Center position (distance from bar center, positive) of every plate in the
 * stack. Slot 0 sits against the inner sleeve shoulder.
 */
export function plateSlots(specs: readonly PlateSpec[], innerEdge: number): number[] {
  const slots: number[] = [];
  let cursor = innerEdge;
  for (const spec of specs) {
    cursor += spec.thickness / 2;
    slots.push(cursor);
    cursor += spec.thickness / 2;
  }
  return slots;
}
