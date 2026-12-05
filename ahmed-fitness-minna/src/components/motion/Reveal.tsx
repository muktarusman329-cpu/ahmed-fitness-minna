"use client";

import {
  useEffect,
  useRef,
  type ElementType,
  type ReactNode,
  type CSSProperties,
} from "react";
import { REDUCED_MOTION_QUERY } from "@/components/motion/useMotionAllowed";

type RevealProps = {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  /** Stagger offset in milliseconds. */
  delay?: number;
};

/**
 * Reveals its content once it scrolls into view. Content is server-rendered
 * visible and only hidden after hydration for elements below the fold, so a
 * JavaScript failure never leaves the page blank.
 */
export function Reveal({
  children,
  as: Tag = "div",
  className = "",
  delay = 0,
}: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    const rect = element.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) return;

    element.setAttribute("data-reveal", "pending");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          element.removeAttribute("data-reveal");
          element.classList.add("is-revealed");
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(element);
    return () => {
      observer.disconnect();
      element.removeAttribute("data-reveal");
    };
  }, []);

  const style =
    delay > 0 ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined;

  return (
    <Tag
      ref={ref}
      className={`reveal ${className}`.trim()}
      style={style}
      data-reveal-root=""
    >
      {children}
    </Tag>
  );
}
