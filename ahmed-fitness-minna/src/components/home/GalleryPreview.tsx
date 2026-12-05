import Link from "next/link";
import { SmartImage } from "@/components/media/SmartImage";
import { ArrowRightIcon } from "@/components/ui/Icons";
import type { GalleryItem } from "@/config/schema";

export function GalleryPreview({ gallery }: { gallery: GalleryItem[] }) {
  const items = gallery.slice(0, 5);
  if (items.length === 0) return null;

  return (
    <div
      className={`gallery-grid gallery-grid--preview${items.length === 2 ? " gallery-grid--preview--two" : ""}`}
    >
      {items.map((item, index) => {
        const title = item.id.replace(/[-_]/g, " ");
        return (
          <Link
            key={item.id}
            href="/gallery"
            className={`gallery-tile gallery-tile--${index + 1}`}
            aria-label={`${title}.${index === 0 ? " View gallery." : ""} ${item.image.alt}. Open the gallery.`}
          >
            <SmartImage
              src={item.image.src}
              alt=""
              width={item.image.width}
              height={item.image.height}
              sizes={
                items.length === 2
                  ? "(max-width: 640px) 92vw, (max-width: 1000px) 45vw, 48vw"
                  : "(max-width: 640px) 92vw, (max-width: 1000px) 45vw, 340px"
              }
            />
            <span className="gallery-tile__overlay" aria-hidden="true">
              <span className="gallery-tile__title">{title}</span>{" "}
              {index === 0 ? (
                <span className="gallery-tile__cta">
                  View gallery
                  <ArrowRightIcon size={16} />
                </span>
              ) : null}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
