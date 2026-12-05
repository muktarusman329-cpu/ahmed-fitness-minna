import Image from "next/image";
import { ArrowRightIcon } from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Magnetic } from "@/components/motion/Magnetic";
import type { SiteContent } from "@/server/content";

const HERO_ATHLETE = {
  src: "/content/hero/ahmed-athlete.webp",
  width: 827,
  height: 1076,
  alt: "Muscular bodybuilder in a training vest standing with arms crossed against a dark studio backdrop",
};

export function Hero({ content }: { content: SiteContent }) {
  return (
    <section className="hero hero--stage" aria-labelledby="hero-title">
      <div className="hero__inner container">
        <div className="hero__copy">
          <p className="hero__label">{content.brand.name}</p>
          <h1 id="hero-title">
            Train with
            <br />
            purpose<span className="hero__dot" aria-hidden="true">.</span>
          </h1>
          <p className="hero__subtext">
            Build strength. Push limits. Become stronger.
          </p>
          <div className="hero__actions">
            <Magnetic>
              <ButtonLink href="/join" variant="primary" className="btn--large">
                Join now
                <ArrowRightIcon size={18} aria-hidden="true" />
              </ButtonLink>
            </Magnetic>
            <ButtonLink
              href="/programs"
              variant="secondary"
              className="btn--large hero__secondary"
            >
              Explore programs
            </ButtonLink>
          </div>
        </div>
      </div>

      <div className="hero__athlete">
        <Image
          className="hero__athlete-img"
          src={HERO_ATHLETE.src}
          width={HERO_ATHLETE.width}
          height={HERO_ATHLETE.height}
          alt={HERO_ATHLETE.alt}
          priority
          fetchPriority="high"
          quality={88}
          sizes="(max-width: 900px) 92vw, 760px"
        />
      </div>

      <div className="hero__shade" aria-hidden="true" />
    </section>
  );
}
