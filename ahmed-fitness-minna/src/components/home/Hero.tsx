import { ArrowRightIcon } from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Magnetic } from "@/components/motion/Magnetic";
import { SmartImage } from "@/components/media/SmartImage";
import PatternWaves from "@/components/home/PatternWaves";
import type { SiteContent } from "@/server/content";

export function Hero({
  content,
  hasPublishedPlans,
}: {
  content: SiteContent;
  hasPublishedPlans: boolean;
}) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      {content.hero.poster ? (
        <div className="hero-visual">
          <div className="scene-panel scene-panel--hero">
            <SmartImage
              className="scene-poster"
              src={content.hero.poster.src}
              alt={content.hero.poster.alt}
              fill
              sizes="100vw"
              priority
            />
          </div>
        </div>
      ) : null}
      <div className="hero__pattern" aria-hidden="true">
        <PatternWaves
          preset="silk"
          spacing={14}
          markSize={0.58}
          depth={0.48}
          shine={0.45}
          contrast={1}
          speed={0.16}
          direction={20}
          color="#FF6B3D"
          backgroundColor="rgba(28, 28, 28, 0)"
          opacity={0.78}
          fade="edges"
          fadeSize={0.58}
          interactive={false}
          cursorStrength={0}
          className="hero__pattern-canvas"
        />
      </div>
      <div className="container hero__grid">
        <div className="hero__copy">
          <span className="eyebrow hero__eyebrow">{content.brand.tagline}</span>
          <h1 id="hero-title">
            {content.hero.headline || content.brand.tagline || content.brand.name}
          </h1>
          {content.hero.subtext ? (
            <p className="hero__subtext">{content.hero.subtext}</p>
          ) : null}
          {content.leadForm.enabled || hasPublishedPlans ? (
            <div className="hero__actions">
              {content.leadForm.enabled ? (
                <Magnetic>
                  <ButtonLink href="/join" className="btn--primary btn--large">
                    {content.hero.primaryCta || "Send an enquiry"}
                    <ArrowRightIcon size={18} aria-hidden="true" />
                  </ButtonLink>
                </Magnetic>
              ) : null}
              {hasPublishedPlans ? (
              <ButtonLink href="/pricing" className="btn--secondary btn--large">
                  {content.hero.secondaryCta || "View plans"}
              </ButtonLink>
              ) : null}
            </div>
          ) : null}
          {content.contact.address ? (
            <p className="hero__meta">
              <span>{content.contact.address}</span>
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
