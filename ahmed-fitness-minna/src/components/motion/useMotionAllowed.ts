"use client";

import { useEffect, useState } from "react";

export const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function useMediaFlag(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}

/** True only on fine-pointer devices that have not requested reduced motion. */
export function useMotionAllowed(): boolean {
  const finePointer = useMediaFlag(FINE_POINTER_QUERY);
  const reducedMotion = useMediaFlag(REDUCED_MOTION_QUERY);
  return finePointer && !reducedMotion;
}

export function useReducedMotion(): boolean {
  return useMediaFlag(REDUCED_MOTION_QUERY);
}
