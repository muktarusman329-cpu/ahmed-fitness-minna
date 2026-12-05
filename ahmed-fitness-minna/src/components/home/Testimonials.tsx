import Image from "next/image";
import { Reveal } from "@/components/motion/Reveal";
import type { Testimonial } from "@/config/schema";

export function Testimonials({
  testimonials,
}: {
  testimonials: Testimonial[];
}) {
  if (testimonials.length === 0) return null;

  return (
    <>
      <ul className="testimonial-grid">
        {testimonials.map((testimonial, index) => (
          <Reveal
            as="li"
            key={`${testimonial.name}-${index}`}
            className="testimonial-card"
            delay={Math.min(index * 60, 240)}
          >
            <figure className="testimonial-card__figure">
              <blockquote>
                <p>“{testimonial.quote}”</p>
              </blockquote>
              <figcaption>
                <span className="testimonial-card__name">{testimonial.name}</span>
                <span className="testimonial-card__detail">{testimonial.detail}</span>
                {testimonial.photo ? (
                  <span className="testimonial-card__avatar">
                    <Image
                      src={testimonial.photo.src}
                      alt={testimonial.photo.alt}
                      width={48}
                      height={48}
                      loading="lazy"
                    />
                  </span>
                ) : null}
              </figcaption>
            </figure>
        </Reveal>
      ))}
      </ul>
    </>
  );
}