import Image from "next/image";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ArrowRightIcon } from "@/components/ui/Icons";
import type { SiteContent } from "@/server/content";

export function CtaBand({ content }: { content: SiteContent }) {
  return (
    <section className="cta-band">
      <div className="cta-band__media">
        <Image
          src={content.hero.poster.src}
          alt=""
          fill
          sizes="(max-width: 720px) 100vw, 50vw"
          className="cta-band__media-img"
        />
      </div>

      <div className="cta-band__copy">
        <h2 className="cta-band__headline">{content.hero.headline}</h2>
        <p className="cta-band__body">
          {content.hero.subtext}
        </p>
        <div className="cta-band__actions">
          <ButtonLink href="/join" className="btn--primary btn--full">
            {content.hero.primaryCta}
            <ArrowRightIcon size={18} aria-hidden="true" />
          </ButtonLink>
          {content.plans.length > 0 && (
            <ButtonLink
              href="/pricing"
              className="btn--secondary btn--full"
              aria-label="Compare plans"
            >
              {content.hero.secondaryCta}
            </ButtonLink>
          )}
        </div>
      </div>
    </section>
  );
}