import { ButtonLink } from "@/components/ui/ButtonLink";
import { Magnetic } from "@/components/motion/Magnetic";
import type { SiteContent } from "@/server/content";

export function CtaBand({ content }: { content: SiteContent }) {
  const hasContact = Boolean(
    content.contact.phone || content.contact.email || content.contact.whatsappNumber,
  );
  if (!hasContact) return null;

  return (
    <section className="cta-band" aria-labelledby="cta-title">
      <div className="cta-band__copy">
        <h2 className="cta-band__headline" id="cta-title">
          Contact AHMED FITNESS
        </h2>
      </div>
      <div className="cta-band__actions">
        <Magnetic className="magnetic--block">
          <ButtonLink href="/contact" className="btn--primary btn--full">
            Contact details
          </ButtonLink>
        </Magnetic>
      </div>
    </section>
  );
}
