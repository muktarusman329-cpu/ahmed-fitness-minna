"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { ImageAsset } from "@/config/schema";

type Props = {
  slides: ImageAsset[];
  intervalSeconds: number;
};

export function HeroCarousel({ slides, intervalSeconds }: Props) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [documentHidden, setDocumentHidden] = useState(false);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  // Rotating images are below the critical path; loading them after the page's
  // own assets keeps the first paint and LCP fighting only the active slide.
  const [deferredReady, setDeferredReady] = useState(false);
  const visibleSlides = slides.filter((slide) => !failedSources.includes(slide.src));
  const slideCount = visibleSlides.length;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const update = () => setDocumentHidden(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (active >= slideCount) setActive(0);
  }, [active, slideCount]);

  useEffect(() => {
    if (deferredReady) return;
    const reveal = () => setDeferredReady(true);
    if (document.readyState === "complete") {
      if (typeof window.requestIdleCallback === "function") {
        const idle = window.requestIdleCallback(reveal, { timeout: 2000 });
        return () => window.cancelIdleCallback(idle);
      }
      const timer = window.setTimeout(reveal, 250);
      return () => window.clearTimeout(timer);
    }
    window.addEventListener("load", reveal, { once: true });
    return () => window.removeEventListener("load", reveal);
  }, [deferredReady]);

  useEffect(() => {
    if (slideCount < 2 || paused || reducedMotion || documentHidden) return;
    const timer = window.setInterval(
      () => setActive((current) => (current + 1) % slideCount),
      Math.max(3, intervalSeconds) * 1000,
    );
    return () => window.clearInterval(timer);
  }, [active, documentHidden, intervalSeconds, paused, reducedMotion, slideCount]);

  if (!slideCount) {
    return <div className="hero__media hero__media--empty" aria-hidden="true" />;
  }

  return (
    <>
      <div
        className="hero__media"
        role="group"
        aria-roledescription="carousel"
        aria-label="Gym photos"
      >
        {visibleSlides.map((slide, index) => (
          <div
            className={`hero__slide${index === active ? " is-active" : ""}`}
            key={slide.src}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${visibleSlides.length}`}
            aria-hidden={index === active ? undefined : true}
          >
            {index === active || deferredReady ? (
              <Image
                className="hero__slide-img"
                src={slide.src}
                alt={slide.alt}
                fill
                priority={index === 0}
                fetchPriority={index === 0 ? "high" : "low"}
                quality={85}
                sizes="100vw"
                onError={() =>
                  setFailedSources((current) =>
                    current.includes(slide.src) ? current : [...current, slide.src],
                  )
                }
              />
            ) : null}
          </div>
        ))}
      </div>
      {visibleSlides.length > 1 ? (
        <div className="hero__dots-layer">
          <div className="container">
            <div
              className="hero__dots"
              role="group"
              aria-label="Choose a hero photo"
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onFocus={() => setPaused(true)}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setPaused(false);
                }
              }}
            >
              {visibleSlides.map((slide, index) => (
                <button
                  className={`hero__dot${index === active ? " is-active" : ""}`}
                  key={slide.src}
                  type="button"
                  aria-label={`Show photo ${index + 1} of ${visibleSlides.length}`}
                  aria-current={index === active ? "true" : undefined}
                  onClick={() => setActive(index)}
                />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
