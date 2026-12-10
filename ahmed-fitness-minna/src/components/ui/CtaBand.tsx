import { ButtonLink } from "@/components/ui/ButtonLink";
import { SmartImage } from "@/components/media/SmartImage";
import { getContent } from "@/server/content";

export async function CtaBand() {
  const content = await getContent();
  const { footer } = content;
  const { cta } = footer;
  const headline = cta.headline.trim();
  if (!headline) return null;

  const image = cta.image ?? content.hero.poster ?? content.gallery[0]?.image ?? null;
  const ctaLabel = cta.ctaLabel.trim() || "Join now";
  const ctaHref = cta.ctaHref || "/join";

  return (
    <section className="footer-cta" aria-labelledby="footer-cta-title">
      {image ? (
        <>
          <div className="footer-cta__media" aria-hidden="true">
            <SmartImage
              className="footer-cta__photo"
              src={image.src}
              alt=""
              fill
              sizes="100vw"
            />
          </div>
          <div className="footer-cta__scrim" aria-hidden="true" />
        </>
      ) : null}
      <div className="container footer-cta__inner">
        <h2 className="footer-cta__headline" id="footer-cta-title">
          {headline}
        </h2>
        {cta.subtext.trim() ? <p className="footer-cta__text">{cta.subtext}</p> : null}
        <div className="footer-cta__actions">
          <ButtonLink href={ctaHref} variant="primary">
            {ctaLabel}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
