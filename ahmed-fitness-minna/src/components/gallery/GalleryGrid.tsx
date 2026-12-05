"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousOverflow = useRef("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (openIndex === null) {
      if (dialog.open) dialog.close();
      return;
    }

    if (!dialog.open) {
      previousOverflow.current = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      dialog.showModal();
    }
  }, [openIndex]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => {
      document.body.style.overflow = previousOverflow.current;
      setOpenIndex(null);
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const current = openIndex === null ? null : items[openIndex];

  const move = (direction: 1 | -1) => {
    setOpenIndex((index) => {
      if (index === null) return index;
      return (index + direction + items.length) % items.length;
    });
  };

  const onDialogKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      move(1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      move(-1);
    }
  };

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
                <MaximizeIcon size={18} />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className="lightbox"
        aria-label="Gallery image viewer"
        onKeyDown={onDialogKeyDown}
      >
        {current ? (
          <>
            <div className="lightbox__bar">
              <span className="lightbox__count">
                {(openIndex ?? 0) + 1} of {items.length}
              </span>
              <button
                type="button"
                className="icon-button"
                onClick={() => setOpenIndex(null)}
                aria-label="Close gallery"
              >
                <CloseIcon size={22} aria-hidden="true" />
              </button>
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
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => move(-1)}
                    aria-label="Previous image"
                  >
                    <ChevronLeftIcon size={22} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => move(1)}
                    aria-label="Next image"
                  >
                    <ChevronRightIcon size={22} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </dialog>
    </>
  );
}
