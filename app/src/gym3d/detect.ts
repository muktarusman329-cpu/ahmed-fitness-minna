import { shouldUseFallback, type CapabilityInput } from './capability';

interface NavigatorExtras {
  connection?: { saveData?: boolean };
  deviceMemory?: number;
}

function probeWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Read real browser capabilities. Only call client-side. */
export function detectCapabilities(): CapabilityInput {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') {
    return { webgl: false, saveData: false, deviceMemoryGB: undefined, hardwareConcurrency: undefined };
  }
  const nav = navigator as Navigator & NavigatorExtras;
  return {
    webgl: probeWebGL(),
    saveData: nav.connection?.saveData === true,
    deviceMemoryGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    hardwareConcurrency:
      typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
  };
}

export function detectShouldFallback(): boolean {
  return shouldUseFallback(detectCapabilities());
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function isCoarsePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}
