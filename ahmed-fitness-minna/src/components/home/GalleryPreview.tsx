import Link from "next/link";
import { SmartImage } from "@/components/media/SmartImage";
import { ArrowRightIcon } from "@/components/ui/Icons";
import type { GalleryItem } from "@/config/schema";

function tileTitle(item: GalleryItem) {
  const label = item.label?.trim();
  if (label) return label;
  const alt = item.image.alt.trim();
  if (alt) return alt;
  return item.id.replace(/[-_]/g, " ");
}

export function GalleryPreview({
  gallery,
  eyebrow,
}: {
  gallery: GalleryItem[];
  eyebrow: string;
}) {
  const items = gallery.slice(0, 5);
  if (items.length === 0) return null;
  const mosaic = items.length === 5;

  return (
    <ul className={`gallery-mosaic${mosaic ? "" : " gallery-mosaic--simple"}`}>
      {items.map((item, index) => {
        const title = tileTitle(item);
        return (
          <li
            key={item.id}
            className={
              mosaic && index === 0
                ? "gallery-mosaic__item gallery-mosaic__item--feature"
                : "gallery-mosaic__item"
            }
          >
            <Link href="/gallery" className="gallery-mosaic__link">
              <SmartImage
                src={item.image.src}
                alt=""
                fill
                sizes={
                  mosaic && index === 0
                    ? "(max-width: 900px) 92vw, 48vw"
                    : "(max-width: 900px) 92vw, 24vw"
                }
              />
              <span className="gallery-mosaic__scrim" aria-hidden="true" />
              <span className="gallery-mosaic__content">
                {mosaic && index === 0 ? (
                  <span className="gallery-mosaic__eyebrow">{eyebrow}</span>
                ) : null}
                <span className="gallery-mosaic__title">{title}</span>
                <span className="gallery-mosaic__cta">
                  View gallery
                  <ArrowRightIcon size="caption" aria-hidden="true" />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
