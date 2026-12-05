"use client";

import {
  useEffect,
  useRef,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
} from "react";
import { useMotionAllowed } from "@/components/motion/useMotionAllowed";

type TiltCardProps = HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  /** Maximum rotation in degrees reached at the card corners. */
  maxTilt?: number;
};

/**
 * Adds a restrained pointer tilt to a card. The root element keeps its tag,
 * class name and semantics, so layout and existing hover styles are preserved.
 */
export function TiltCard({
  as: Tag = "div",
  maxTilt = 3,
  className = "",
  style,
  children,
  ...rest
}: TiltCardProps) {
  const allowed = useMotionAllowed();
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (!allowed) {
      element.style.removeProperty("--tilt-rx");
      element.style.removeProperty("--tilt-ry");
      return;
    }

    let frame = 0;
    let rotateX = 0;
    let rotateY = 0;
    let hovering = false;

    const commit = () => {
      frame = 0;
      element.style.setProperty("--tilt-rx", `${rotateX.toFixed(2)}deg`);
      element.style.setProperty("--tilt-ry", `${rotateY.toFixed(2)}deg`);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(commit);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const offsetX = (event.clientX - rect.left) / rect.width - 0.5;
      const offsetY = (event.clientY - rect.top) / rect.height - 0.5;
      rotateX = -offsetY * maxTilt * 2;
      rotateY = offsetX * maxTilt * 2;
      hovering = true;
      schedule();
    };

    const onPointerLeave = () => {
      hovering = false;
      rotateX = 0;
      rotateY = 0;
      schedule();
    };

    element.addEventListener("pointermove", onPointerMove, { passive: true });
    element.addEventListener("pointerleave", onPointerLeave);

    return () => {
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerleave", onPointerLeave);
      if (frame) cancelAnimationFrame(frame);
      if (!hovering) {
        element.style.removeProperty("--tilt-rx");
        element.style.removeProperty("--tilt-ry");
      }
    };
  }, [allowed, maxTilt]);

  return (
    <Tag
      ref={ref}
      className={`tilt-card ${className}`.trim()}
      style={style as CSSProperties | undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}
