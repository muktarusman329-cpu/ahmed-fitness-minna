"use client";

import { useEffect, useRef } from "react";
import { useMotionAllowed } from "@/components/motion/useMotionAllowed";

type InteractiveTarget = HTMLElement | null;

const INTERACTIVE_SELECTOR =
  "a, button, [role='button'], [role='tab'], input, select, textarea, summary, label";

/**
 * Desktop-only additions: a very soft brand spotlight and a subtle companion
 * cursor. The native cursor stays visible; these layers are decorative.
 */
export function SiteEffects() {
  const allowed = useMotionAllowed();
  if (!allowed) return null;

  return (
    <>
      <CursorSpotlight />
      <CompanionCursor />
    </>
  );
}

function CursorSpotlight() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    let frame = 0;
    let x = window.innerWidth / 2;
    let y = window.innerHeight * 0.3;
    let visible = false;

    const commit = () => {
      frame = 0;
      element.style.setProperty("--spotlight-x", `${x}px`);
      element.style.setProperty("--spotlight-y", `${y}px`);
      if (!visible) {
        visible = true;
        element.classList.add("is-active");
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(commit);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      x = event.clientX;
      y = event.clientY;
      schedule();
    };

    const onPointerLeave = () => {
      visible = false;
      element.classList.remove("is-active");
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return <div ref={ref} className="cursor-spotlight" aria-hidden="true" />;
}

function CompanionCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    let frame = 0;
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let ringX = targetX;
    let ringY = targetY;
    let visible = false;
    let interactive: InteractiveTarget = null;

    const show = () => {
      if (visible) return;
      visible = true;
      dot.classList.add("is-active");
      ring.classList.add("is-active");
    };

    const hide = () => {
      visible = false;
      dot.classList.remove("is-active");
      ring.classList.remove("is-active");
    };

    const animate = () => {
      frame = 0;
      ringX += (targetX - ringX) * 0.16;
      ringY += (targetY - ringY) * 0.16;
      dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      ring.style.transform = `translate3d(${ringX.toFixed(2)}px, ${ringY.toFixed(2)}px, 0)`;
      if (Math.abs(targetX - ringX) > 0.2 || Math.abs(targetY - ringY) > 0.2) {
        frame = requestAnimationFrame(animate);
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(animate);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      targetX = event.clientX;
      targetY = event.clientY;
      show();
      const next =
        event.target instanceof Element
          ? (event.target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null)
          : null;
      if (next !== interactive) {
        interactive = next;
        ring.classList.toggle("is-interactive", Boolean(next));
      }
      schedule();
    };

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", hide);
    document.addEventListener("pointerdown", schedule);

    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", hide);
      document.removeEventListener("pointerdown", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <>
      <div ref={dotRef} className="site-cursor__dot" aria-hidden="true" />
      <div ref={ringRef} className="site-cursor__ring" aria-hidden="true" />
    </>
  );
}
