"use client";

import Image from "next/image";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { SiteContent } from "@/server/content";
import { getWhatsAppHref } from "@/lib/site";

export function CtaBand({ content }: { content: SiteContent }) {
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}, I would like to book a free trial.`,
  );

  return (
    <section className="cta-band">
      {content.contact.backgroundImage ? (
        <div className="cta-band__media" aria-hidden="true">
          <Image
            src={content.contact.backgroundImage.src}
            alt=""
            fill
            sizes="(max-width: 1440px) 92vw, 1400px"
            className="cta-band__media-img"
          />
        </div>
      ) : null}

      <div className="cta-band__copy">
        <h2 className="cta-band__headline" id="cta-title">
          Start with a free trial.
        </h2>
        <p className="cta-band__body">
          Tell us what you want to work on and we’ll confirm a time for your first session.
        </p>
      </div>

      <div className="cta-band__actions">
        <ButtonLink href="/join" className="btn--primary btn--full">
          Book a free trial
        </ButtonLink>
        {whatsappHref ? (
          <ButtonLink href={whatsappHref} variant="secondary" newTab className="btn--full">
            Message on WhatsApp
          </ButtonLink>
        ) : (
          <ButtonLink
            href={`tel:${content.contact.phone.replace(/[^\d+]/g, "")}`}
            variant="secondary"
            className="btn--full"
          >
            Call the gym
          </ButtonLink>
        )}
      </div>
    </section>
  );
}
