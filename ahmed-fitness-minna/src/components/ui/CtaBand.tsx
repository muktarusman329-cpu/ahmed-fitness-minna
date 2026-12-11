import { ButtonLink } from "@/components/ui/ButtonLink";
import { SmartImage } from "@/components/media/SmartImage";
import { joinHref } from "@/lib/plans";
import { getContent } from "@/server/content";
import { getPageViewer } from "@/server/authz";

export async function CtaBand() {
  // A band that cannot ask who is looking still has to render, so an unreadable session
  // leaves it on the signed-out destination rather than taking the page with it.
  const [content, viewer] = await Promise.all([
    getContent(),
    getPageViewer().catch(() => null),
  ]);
  const { footer } = content;
  const { cta } = footer;
  const headline = cta.headline.trim();
  if (!headline) return null;

  const image = cta.image ?? content.hero.poster ?? content.gallery[0]?.image ?? null;
  const ctaLabel = cta.ctaLabel.trim() || "Join now";
  const configuredHref = cta.ctaHref || "/join";
  // The untouched default is the join funnel, so it follows the visitor's state exactly like the
  // hero does. A target the owner typed themselves is left precisely as written.
  const ctaHref = configuredHref === "/join" ? joinHref(viewer) : configuredHref;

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
