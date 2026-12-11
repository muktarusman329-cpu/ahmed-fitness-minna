import { ArrowRightIcon } from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { HeroCarousel } from "@/components/home/HeroCarousel";
import { Magnetic } from "@/components/motion/Magnetic";
import { heroSlidesFor } from "@/lib/hero-slides";
import type { SiteContent } from "@/server/content";

export function Hero({ content, ctaHref }: { content: SiteContent; ctaHref: string }) {
  const slides = heroSlidesFor(content.hero.poster, content.hero.slides);
  const eyebrow = content.hero.eyebrow.trim() || content.brand.tagline;
  const headline = content.hero.headline.trim() || content.brand.name;
  const primaryCta = content.hero.primaryCta.trim() || "Join now";
  const secondaryCta = content.hero.secondaryCta.trim() || "Explore programs";

  return (
    <section
      className={`hero hero--stage hero--slider${slides.length ? "" : " hero--no-media"}`}
      aria-labelledby="hero-title"
    >
      <HeroCarousel slides={slides} intervalSeconds={content.hero.rotationSeconds} />
      <div className="hero__scrim" aria-hidden="true" />
      <div className="hero__inner container">
        <div className="hero__copy">
          <p className="hero__label">{eyebrow}</p>
          <h1 id="hero-title">{headline}</h1>
          {content.hero.subtext.trim() ? (
            <p className="hero__subtext">{content.hero.subtext}</p>
          ) : null}
          <div className="hero__actions">
            <Magnetic>
              <ButtonLink href={ctaHref} variant="primary" size="large">
                {primaryCta}
                <ArrowRightIcon size="control" aria-hidden="true" />
              </ButtonLink>
            </Magnetic>
            <ButtonLink href="/programs" variant="secondary" size="large" className="hero__secondary">
              {secondaryCta}
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
