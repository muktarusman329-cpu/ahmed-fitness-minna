/**
 * Pure capability / fallback decision logic. Kept DOM-free so it can be unit
 * tested in Node and reused from any framework.
 */
export interface CapabilityInput {
  /** Whether a WebGL context could be created. */
  readonly webgl: boolean;
  /** navigator.connection.saveData */
  readonly saveData: boolean;
  /** navigator.deviceMemory in GB, undefined when the browser does not report it. */
  readonly deviceMemoryGB: number | undefined;
  /** navigator.hardwareConcurrency, undefined when unavailable. */
  readonly hardwareConcurrency: number | undefined;
}

export const LOW_MEMORY_GB = 2;
export const LOW_CORES = 2;

/**
 * The poster fallback is used when WebGL is missing, the user asked for data
 * savings, or the device is clearly low-end (<= 2 GB RAM or <= 2 cores).
 * Unknown memory/core counts are treated as capable.
 */
export function shouldUseFallback(input: CapabilityInput): boolean {
  if (!input.webgl) return true;
  if (input.saveData) return true;
  if (typeof input.deviceMemoryGB === 'number' && input.deviceMemoryGB <= LOW_MEMORY_GB) {
    return true;
  }
  if (
    typeof input.hardwareConcurrency === 'number' &&
    input.hardwareConcurrency <= LOW_CORES
  ) {
    return true;
  }
  return false;
}
