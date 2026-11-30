import Image from "next/image";
import type { Testimonial } from "@/config/schema";

export function Testimonials({
  testimonials,
  isDemo,
}: {
  testimonials: Testimonial[];
  isDemo: boolean;
}) {
  if (testimonials.length === 0) return null;

  return (
    <>
      <ul className="testimonial-grid">
        {testimonials.map((testimonial, index) => (
          <li key={`${testimonial.name}-${index}`} className="testimonial-card">
            <figure className="testimonial-card__figure">
              <blockquote>
                <p>“{testimonial.quote}”</p>
              </blockquote>
              <figcaption>
                <span className="testimonial-card__name">{testimonial.name}</span>
                <span className="testimonial-card__detail">{testimonial.detail}</span>
                {isDemo && testimonial.photo && (
                  <span className="testimonial-card__avatar">
                    <Image
                      src={testimonial.photo.src}
                      alt={testimonial.photo.alt}
                      width={48}
                      height={48}
                      loading="lazy"
                    />
                  </span>
                )}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      {isDemo ? (
        <p className="testimonial-disclaimer">
          Sample reviews for layout preview only; these are not verified member reviews.
        </p>
      ) : null}
    </>
  );
}