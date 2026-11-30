import Image from "next/image";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { SiteContent } from "@/server/content";

export function Hero({ content }: { content: SiteContent }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-visual">
        <div className="scene-panel scene-panel--hero">
          <Image
            className="scene-poster"
            src={content.hero.poster.src}
            alt={content.hero.poster.alt}
            fill
            sizes="100vw"
            priority
          />
        </div>
      </div>
      <div className="container hero__grid">
        <div className="hero__copy">
          <span className="eyebrow hero__eyebrow">Strength / Coaching / Progress</span>
          <h1 id="hero-title">{content.hero.headline}</h1>
          <p className="hero__subtext">{content.hero.subtext}</p>
          <div className="hero__actions">
            <ButtonLink href="/join" className="btn--primary btn--large">
              {content.hero.primaryCta}
              <ArrowRightIcon size={18} aria-hidden="true" />
            </ButtonLink>
            {content.plans.length > 0 ? (
              <ButtonLink href="/pricing" className="btn--secondary btn--large">
                {content.hero.secondaryCta}
              </ButtonLink>
            ) : null}
          </div>
          <p className="hero__meta">
            <span>{content.contact.address}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
