"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useMotionAllowed } from "@/components/motion/useMotionAllowed";

type MagneticProps = {
  children: ReactNode;
  className?: string;
  /** Fraction of the cursor offset applied as movement. */
  strength?: number;
  /** Maximum travel in pixels. */
  max?: number;
};

/**
 * Wraps a primary action so it drifts toward the cursor while it is nearby.
 * The wrapper keeps the layout box; only the inner element moves.
 */
export function Magnetic({
  children,
  className = "",
  strength = 0.22,
  max = 7,
}: MagneticProps) {
  const allowed = useMotionAllowed();
  const hostRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const inner = innerRef.current;
    if (!host || !inner) return;

    if (!allowed) {
      inner.style.transform = "";
      return;
    }

    let frame = 0;
    let active = false;
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };

    const clamp = (value: number) => Math.max(-max, Math.min(max, value));

    const settle = () => {
      frame = 0;
      current.x += (target.x - current.x) * 0.2;
      current.y += (target.y - current.y) * 0.2;
      const settled =
        !active &&
        Math.abs(target.x - current.x) < 0.1 &&
        Math.abs(target.y - current.y) < 0.1;

      inner.style.transform = settled
        ? ""
        : `translate3d(${current.x.toFixed(2)}px, ${current.y.toFixed(2)}px, 0)`;

      if (!settled) frame = requestAnimationFrame(settle);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(settle);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const rect = host.getBoundingClientRect();
      const offsetX = event.clientX - (rect.left + rect.width / 2);
      const offsetY = event.clientY - (rect.top + rect.height / 2);
      target.x = clamp(offsetX * strength);
      target.y = clamp(offsetY * strength);
      active = true;
      schedule();
    };

    const onPointerLeave = () => {
      active = false;
      target.x = 0;
      target.y = 0;
      schedule();
    };

    host.addEventListener("pointermove", onPointerMove, { passive: true });
    host.addEventListener("pointerleave", onPointerLeave);

    return () => {
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerleave", onPointerLeave);
      if (frame) cancelAnimationFrame(frame);
      inner.style.transform = "";
    };
  }, [allowed, max, strength]);

  return (
    <span ref={hostRef} className={`magnetic ${className}`.trim()}>
      <span ref={innerRef} className="magnetic__inner">
        {children}
      </span>
    </span>
  );
}
