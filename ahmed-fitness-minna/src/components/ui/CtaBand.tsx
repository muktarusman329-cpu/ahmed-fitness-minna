import { ArrowRightIcon } from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Magnetic } from "@/components/motion/Magnetic";
import { SmartImage } from "@/components/media/SmartImage";
import { NewsletterForm } from "@/components/forms/NewsletterForm";

const CTA_PHOTO = {
  src: "/content/gallery/Athletic Black Man in Sportswear Outdoor Portrait.jpg",
  alt: "Muscular athlete in black training wear at AHMED FITNESS",
};

export function CtaBand() {
  return (
    <section className="cta-band" aria-labelledby="cta-title">
      <div className="cta-band__media">
        <SmartImage
          className="cta-band__photo"
          src={CTA_PHOTO.src}
          alt={CTA_PHOTO.alt}
          fill
          sizes="100vw"
        />
      </div>
      <div className="container cta-band__inner">
        <div className="cta-band__copy">
          <h2 className="cta-band__headline" id="cta-title">
            Ready to get stronger?
          </h2>          <p className="cta-band__text">Your next chapter starts with one decision.</p>
          <div className="cta-band__actions">
            <Magnetic>
              <ButtonLink href="/join" variant="primary" className="btn--large">
                Join AHMED FITNESS
                <ArrowRightIcon size={18} aria-hidden="true" />
              </ButtonLink>
            </Magnetic>
          </div>
          <div className="cta-band__newsletter">
            <NewsletterForm />
          </div>
        </div>
      </div>
    </section>
  );
}
