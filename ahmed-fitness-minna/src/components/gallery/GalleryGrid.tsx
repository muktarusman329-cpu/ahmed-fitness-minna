"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { SmartImage } from "@/components/media/SmartImage";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  MaximizeIcon,
} from "@/components/ui/Icons";
import type { GalleryItem } from "@/config/schema";

export function GalleryGrid({ items }: { items: GalleryItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const current = openIndex === null ? null : items[openIndex];

  const move = (direction: 1 | -1) => {
    setOpenIndex((index) => {
      if (index === null) return index;
      return (index + direction + items.length) % items.length;
    });
  };

  // The viewer owns the whole viewport while it is open, so the arrow bindings
  // live here instead of on the dialog element the primitive now controls.
  useEffect(() => {
    if (openIndex === null) return;

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      setOpenIndex((index) => {
        if (index === null) return index;
        return (index + direction + items.length) % items.length;
      });
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openIndex, items.length]);

  return (
    <>
      <ul className="gallery-grid">
        {items.map((item, index) => (
          <li key={item.id} className={`gallery-tile gallery-tile--${index + 1}`}>
            <button
              type="button"
              className="gallery-tile__button"
              onClick={() => setOpenIndex(index)}
              aria-label={`Open image: ${item.image.alt}`}
            >
              <SmartImage
                src={item.image.src}
                alt=""
                width={item.image.width}
                height={item.image.height}
                sizes="(max-width: 640px) 92vw, (max-width: 1000px) 45vw, 360px"
              />
              <span className="gallery-tile__overlay" aria-hidden="true">
                <MaximizeIcon size="control" />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog
        open={openIndex !== null}
        onOpenChange={(open) => {
          if (!open) setOpenIndex(null);
        }}
        className="lightbox"
        ariaLabel="Gallery image viewer"
        backdropDismiss={false}
      >
        {current ? (
          <>
            <div className="lightbox__bar">
              <span className="lightbox__count">
                {(openIndex ?? 0) + 1} of {items.length}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="icon-button"
                onClick={() => setOpenIndex(null)}
                aria-label="Close gallery"
              >
                <CloseIcon size="feature" aria-hidden="true" />
              </Button>
            </div>
            <div className="lightbox__stage">
              <SmartImage
                src={current.image.src}
                alt={current.image.alt}
                fill
                sizes="min(94vw, 1100px)"
                priority
                className="lightbox__image"
              />
            </div>
            <div className="lightbox__footer">
              <p>{current.image.alt}</p>
              {items.length > 1 ? (
                <div className="lightbox__nav">
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="icon-button"
                    onClick={() => move(-1)}
                    aria-label="Previous image"
                  >
                    <ChevronLeftIcon size="feature" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="icon-button"
                    onClick={() => move(1)}
                    aria-label="Next image"
                  >
                    <ChevronRightIcon size="feature" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </Dialog>
    </>
  );
}
